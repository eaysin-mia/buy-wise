import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import {
  ErrorCode,
  type MatchMethod,
  type RunTrigger,
  type SellerType,
} from '@buywise/dtos';
import type {
  BrandDto,
  ProductDto,
  ProductRefreshResponseDto,
  ProductVariantDto,
  ResolveProductDto,
  ResolveProductResponseDto,
} from '@buywise/dtos/catalog';
import type {
  EntityMatchDecisionDto,
  MatchCandidateInputDto,
} from '@buywise/dtos/matching';
import type {
  JobDto,
  ParsedPageOfferDto,
  SourceDto,
} from '@buywise/dtos/sources';
import { TransactionService } from '#infra/database/transaction.service.js';
import { DomainError } from '#infra/http/http-exception.filter.js';
import { stripTrackingParams } from '#infra/http/url-utils.js';
import { RateLimitExceededError } from '#infra/infra.errors.js';
import { RateLimitService } from '#infra/rate-limit/rate-limit.service.js';
import { SafeFetcher } from '#infra/safe-fetcher.service.js';
import { CatalogEntityNotFoundError } from '#modules/catalog/catalog.errors.js';
import { CatalogDomain } from '#modules/catalog/domain/catalog.domain.js';
import {
  normalizeIdentifierValue,
  normalizeName,
  resolveIdentifierScopeKey,
} from '#modules/catalog/domain/catalog.normalizers.js';
import { BrandRepository } from '#modules/catalog/repositories/brand/brand.repository.js';
import { ProductIdentifierRepository } from '#modules/catalog/repositories/product-identifier/product-identifier.repository.js';
import { ProductVariantRepository } from '#modules/catalog/repositories/product-variant/product-variant.repository.js';
import { ProductRepository } from '#modules/catalog/repositories/product/product.repository.js';
import { EvidenceDomain } from '#modules/evidence/domain/evidence.domain.js';
import { SourcesDomain } from '#modules/ingestion/domain/sources.domain.js';
import { parseJsonLdProductPage } from '#modules/ingestion/parsers/jsonld-product.parser.js';
import { IngestionRunRepository } from '#modules/ingestion/repositories/ingestion-run/ingestion-run.repository.js';
import { JobRepository } from '#modules/ingestion/repositories/job/job.repository.js';
import { SourceRepository } from '#modules/ingestion/repositories/source/source.repository.js';
import {
  SEARCH_PORT,
  type SearchPort,
} from '#modules/ingestion/search/search.port.js';
import { ListingRepository } from '#modules/listings/repositories/listing/listing.repository.js';
import { SellerRepository } from '#modules/listings/repositories/seller/seller.repository.js';
import { PricesDomain } from '#modules/prices/domain/prices.domain.js';
import { buildMatchDecision } from './matching.rules.js';

function slugifySeller(name: string, sourceKey: string): string {
  const base = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${sourceKey}-${base || 'seller'}`.slice(0, 80);
}

function mapSourceTypeToSellerType(sourceType: SourceDto['type']): SellerType {
  if (sourceType === 'MANUFACTURER') return 'MANUFACTURER_STORE';
  if (sourceType === 'OFFICIAL_RETAILER') return 'OFFICIAL_RETAILER';
  if (sourceType === 'RETAILER') return 'RETAILER';
  if (sourceType === 'MARKETPLACE') return 'MARKETPLACE_SELLER';
  return 'UNKNOWN';
}

@Injectable()
export class MatchingDomain {
  constructor(
    private readonly products: ProductRepository,
    private readonly variants: ProductVariantRepository,
    private readonly identifiers: ProductIdentifierRepository,
    private readonly brands: BrandRepository,
    private readonly sources: SourceRepository,
    private readonly sourcesDomain: SourcesDomain,
    private readonly runs: IngestionRunRepository,
    private readonly jobs: JobRepository,
    private readonly sellers: SellerRepository,
    private readonly listings: ListingRepository,
    private readonly prices: PricesDomain,
    private readonly evidence: EvidenceDomain,
    private readonly catalogDomain: CatalogDomain,
    private readonly safeFetcher: SafeFetcher,
    private readonly tx: TransactionService,
    private readonly rateLimits: RateLimitService,
    @Inject(SEARCH_PORT) private readonly searchPort: SearchPort,
  ) {}

  async matchCandidate(
    candidate: MatchCandidateInputDto,
  ): Promise<EntityMatchDecisionDto> {
    const brandPage = await this.brands.findMany({ limit: 200 });
    const knownBrands: BrandDto[] = brandPage.items;
    const knownBrandNames = knownBrands.map((b) => b.name);

    let matchedProduct: ProductDto | undefined;
    let preferredVariantId: string | undefined;
    let method: MatchMethod = 'TITLE_SIMILARITY';
    let identifierCollision = false;

    const matchedBrand = candidate.brandName
      ? knownBrands.find(
          (b) =>
            normalizeName(b.name) === normalizeName(candidate.brandName ?? ''),
        )
      : undefined;

    for (const ident of candidate.identifiers) {
      const normalizedValue = normalizeIdentifierValue(ident.type, ident.value);
      const scopeKey = resolveIdentifierScopeKey(
        ident.type,
        matchedBrand?.id ?? 'UNKNOWN',
        candidate.sourceId,
      );
      const found = await this.identifiers.findByScopedValue(
        ident.type,
        normalizedValue,
        scopeKey,
      );
      if (found) {
        const prod = await this.products.findById(found.productId);
        if (prod && prod.status !== 'MERGED') {
          if (matchedProduct && matchedProduct.id !== prod.id) {
            identifierCollision = true;
          } else {
            matchedProduct = prod;
            preferredVariantId = found.variantId;
            method =
              ident.type === 'MODEL_NUMBER'
                ? 'MODEL_NUMBER'
                : 'IDENTIFIER_EXACT';
          }
        }
      }
    }

    if (!matchedProduct) {
      const query = candidate.modelNumber ?? candidate.title;
      const searchHits = await this.products.searchActiveCandidates(query, 5);
      if (searchHits.length > 0) {
        matchedProduct = searchHits[0];
        method = candidate.modelNumber ? 'MODEL_NUMBER' : 'TITLE_SIMILARITY';
      }
    }

    const variants: ProductVariantDto[] = matchedProduct
      ? await this.variants.findByProduct(matchedProduct.id)
      : [];
    const expectedBrand = matchedProduct
      ? knownBrands.find((b) => b.id === matchedProduct.brandId)
      : undefined;

    return buildMatchDecision({
      candidate,
      matchedProduct,
      expectedBrandName: expectedBrand?.name,
      knownBrandNames,
      variants,
      preferredVariantId,
      method,
      identifierCollision,
    });
  }

  async ingestUrl(input: {
    url: string;
    country: string;
    currency: string;
    trigger?: RunTrigger;
  }): Promise<{
    source: SourceDto;
    offer: ParsedPageOfferDto | null;
    decision: EntityMatchDecisionDto | null;
    listingId?: string;
  }> {
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(input.url);
    } catch {
      throw new DomainError(
        ErrorCode.VALIDATION_ERROR,
        `Invalid URL: ${input.url}`,
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }

    const source = await this.sources.findActiveByHostname(parsedUrl.hostname);
    if (!source) {
      throw new DomainError(
        ErrorCode.VALIDATION_ERROR,
        `Unsupported source domain "${parsedUrl.hostname}"; please search by product name instead`,
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }

    const startedAt = new Date();
    const cleanedUrl = stripTrackingParams(parsedUrl.toString());

    try {
      const response = await this.safeFetcher.fetch(cleanedUrl, {
        allowedHosts: [source.domain],
        respectsRobotsTxt: source.policy.respectsRobotsTxt,
        rateLimitPerMinute: source.policy.rateLimitPerMinute,
      });

      if (response.status < 200 || response.status >= 300) {
        throw new DomainError(
          ErrorCode.NOT_FOUND,
          `Upstream page returned HTTP ${response.status}`,
          HttpStatus.BAD_GATEWAY,
        );
      }

      const offer = parseJsonLdProductPage({
        html: response.text,
        url: cleanedUrl,
        sourceId: source.id,
        defaultCountry: input.country,
        defaultCurrency: input.currency,
        sellerNameFallback: source.name,
      });

      if (!offer) {
        await this.runs.create({
          sourceId: source.id,
          kind: 'PRODUCT_REFRESH',
          trigger: input.trigger ?? 'USER_RESEARCH',
          target: { query: cleanedUrl },
          status: 'PARTIAL',
          counts: { fetched: 1, parsed: 0 },
          errors: [
            {
              code: 'PARSE_FAILED',
              message: 'No Schema.org Product JSON-LD found on page',
              url: cleanedUrl,
            },
          ],
          durationMs: Date.now() - startedAt.getTime(),
          startedAt,
          finishedAt: new Date(),
        });
        await this.sourcesDomain.recordRunOutcome(source.id, { success: true });
        return { source, offer: null, decision: null };
      }

      const decision = await this.matchCandidate({
        sourceId: source.id,
        title: offer.title,
        brandName: offer.brandName,
        modelNumber: offer.modelNumber,
        condition: offer.condition,
        identifiers: offer.identifiers,
        attributes: offer.attributes,
      });

      if (decision.rejected) {
        await this.runs.create({
          sourceId: source.id,
          kind: 'LISTING_REFRESH',
          trigger: input.trigger ?? 'USER_RESEARCH',
          target: { query: cleanedUrl },
          status: 'SUCCEEDED',
          counts: { fetched: 1, parsed: 1, rejected: 1 },
          durationMs: Date.now() - startedAt.getTime(),
          startedAt,
          finishedAt: new Date(),
        });
        await this.sourcesDomain.recordRunOutcome(source.id, { success: true });
        return { source, offer, decision };
      }

      const { savedListing, createdNew } = await this.tx.withTransaction(
        async (session) => {
          const seller = await this.sellers.findOrCreateForSource(
            {
              name: offer.sellerName,
              slug: slugifySeller(offer.sellerName, source.key),
              type: mapSourceTypeToSellerType(source.type),
              sourceId: source.id,
              domain: source.domain,
              url: offer.sellerUrl ?? source.baseUrl,
              countries: [offer.country],
              authorizedForBrandIds: [],
              status: 'ACTIVE',
            },
            session,
          );

          const listingKey = `${source.id}|${seller.id}|${offer.sku ?? offer.canonicalUrl}`;
          const existingListing = await this.listings.findByListingKey(
            listingKey,
            session,
          );
          const listingId = existingListing?.id ?? this.listings.nextId();

          const obsResult = await this.prices.recordObservationIfChanged(
            {
              listingId,
              previous: existingListing
                ? {
                    priceMinor: existingListing.current.priceMinor,
                    listPriceMinor: existingListing.current.listPriceMinor,
                    shippingMinor: existingListing.current.shippingMinor,
                    availability: existingListing.current.availability,
                  }
                : null,
              next: {
                priceMinor: offer.priceMinor,
                listPriceMinor: offer.listPriceMinor,
                shippingMinor: offer.shippingMinor,
                availability: offer.availability,
                currency: offer.currency,
              },
              observedAt: offer.snapshot.fetchedAt,
            },
            session,
          );

          const combinedFlags = [...decision.flags];
          if (obsResult.check.addFlag) {
            combinedFlags.push(obsResult.check.addFlag);
          }

          const upserted = await this.listings.upsertIngested(
            {
              id: listingId,
              listingKey,
              sourceId: source.id,
              sellerId: seller.id,
              externalId: offer.sku,
              url: offer.url,
              canonicalUrl: offer.canonicalUrl,
              isAffiliate: source.affiliate.enabled,
              title: offer.title,
              rawAttributes: offer.attributes,
              productId: decision.productId,
              variantId: decision.variantId,
              match: {
                result: decision.result,
                state: decision.state,
                method: decision.method,
                confidence: decision.confidence,
                reasons: decision.reasons,
                candidateVariantIds: decision.candidateVariantIds,
              },
              condition: offer.condition,
              country: offer.country,
              currency: offer.currency,
              current: {
                priceMinor: offer.priceMinor,
                listPriceMinor: offer.listPriceMinor,
                shippingMinor: offer.shippingMinor,
                availability: offer.availability,
              },
              shouldUpdatePriceFields:
                obsResult.check.shouldUpdateListingCurrent,
              priceOrAvailabilityChanged: obsResult.recorded,
              previousCurrent: existingListing
                ? {
                    priceMinor: existingListing.current.priceMinor,
                    lastChangedAt: existingListing.current.lastChangedAt,
                  }
                : undefined,
              existingStatus: existingListing?.status,
              flags: combinedFlags,
              observedAtIso: offer.snapshot.fetchedAt,
            },
            session,
          );

          return {
            savedListing: upserted,
            createdNew: !existingListing,
            sellerId: seller.id,
          };
        },
      );

      if (decision.productId) {
        for (const spec of offer.specs.slice(0, 20)) {
          await this.evidence.recordEvidence({
            subject: 'SPECIFICATION',
            subjectKey: spec.key,
            productId: decision.productId,
            ...(decision.variantId ? { variantId: decision.variantId } : {}),
            sellerId: savedListing.sellerId,
            listingId: savedListing.id,
            sourceId: source.id,
            sourceType: source.type,
            url: offer.canonicalUrl,
            title: offer.title,
            claimKind: 'SOURCE_CLAIM',
            claim: `${spec.key}: ${spec.rawText}`.slice(0, 500),
            value: {
              type: 'TEXT',
              text: spec.rawText,
              rawText: spec.rawText,
            },
            confidence: source.trust.SPECIFICATION ?? 0.75,
            observedAt: offer.snapshot.fetchedAt,
            snapshot: {
              contentHash: offer.snapshot.contentHash,
              fetchedAt: offer.snapshot.fetchedAt,
            },
            extractedBy: 'PARSER',
          });
        }
      }

      await this.runs.create({
        sourceId: source.id,
        kind: 'LISTING_REFRESH',
        trigger: input.trigger ?? 'USER_RESEARCH',
        target: {
          ...(decision.productId ? { productId: decision.productId } : {}),
          listingId: savedListing.id,
          query: cleanedUrl,
        },
        status: 'SUCCEEDED',
        counts: {
          fetched: 1,
          parsed: 1,
          created: createdNew ? 1 : 0,
          updated: createdNew ? 0 : 1,
        },
        durationMs: Date.now() - startedAt.getTime(),
        startedAt,
        finishedAt: new Date(),
      });
      await this.sourcesDomain.recordRunOutcome(source.id, { success: true });

      return { source, offer, decision, listingId: savedListing.id };
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : String(err);
      await this.runs.create({
        sourceId: source.id,
        kind: 'LISTING_REFRESH',
        trigger: input.trigger ?? 'USER_RESEARCH',
        target: { query: cleanedUrl },
        status: 'FAILED',
        counts: { fetched: 1, failed: 1 },
        errors: [
          {
            code: 'FETCH_FAILED',
            message: errorMessage.slice(0, 500),
            url: cleanedUrl,
          },
        ],
        durationMs: Date.now() - startedAt.getTime(),
        startedAt,
        finishedAt: new Date(),
      });
      await this.sourcesDomain.recordRunOutcome(source.id, {
        success: false,
        errorMessage,
      });
      throw err;
    }
  }

  async resolveProduct(
    dto: ResolveProductDto,
  ): Promise<ResolveProductResponseDto> {
    if (dto.inputType === 'URL') {
      const ingested = await this.ingestUrl({
        url: dto.input,
        country: dto.country,
        currency: dto.currency,
        trigger: 'USER_RESEARCH',
      });
      return {
        status: ingested.decision?.productId ? 'MATCHED' : 'UNMATCHED',
        ...(ingested.decision?.productId
          ? { productId: ingested.decision.productId }
          : {}),
        ...(ingested.decision?.variantId
          ? { variantId: ingested.decision.variantId }
          : {}),
        ...(ingested.listingId ? { listingId: ingested.listingId } : {}),
        candidates: ingested.decision?.candidateVariantIds ?? [],
      };
    }

    const candidates = await this.products.searchActiveCandidates(
      dto.input,
      10,
    );
    if (candidates.length === 1 && candidates[0]) {
      return {
        status: 'MATCHED',
        productId: candidates[0].id,
        variantId: candidates[0].defaultVariantId,
        candidates: [candidates[0].id],
      };
    }
    return {
      status: 'UNMATCHED',
      candidates: candidates.map((p) => p.id),
    };
  }

  async refreshProduct(
    productIdOrSlug: string,
  ): Promise<ProductRefreshResponseDto> {
    const existing = await this.products.findByIdOrSlug(productIdOrSlug);
    if (!existing) {
      throw new CatalogEntityNotFoundError('Product', productIdOrSlug);
    }

    const rateCheck = await this.rateLimits.consume({
      key: `rl:product:${existing.id}`,
      max: 1,
      windowSeconds: 6 * 3600,
    });
    if (!rateCheck.allowed) {
      throw new RateLimitExceededError(rateCheck.retryAfterSeconds);
    }

    const lease = await this.catalogDomain.claimProductRefreshLease(
      existing.id,
    );
    const lockedUntil =
      lease.product.refresh.lockedUntil ??
      new Date(Date.now() + 15 * 60 * 1000).toISOString();

    if (!lease.acquired) {
      return {
        productId: lease.product.id,
        state: lease.product.refresh.state,
        lockedUntil,
      };
    }

    try {
      const job = await this.jobs.enqueue({
        type: 'REFRESH_LISTING',
        payload: lease.product.officialUrl
          ? {
              productId: lease.product.id,
              kind: 'PRODUCT_REFRESH',
              trigger: 'USER_RESEARCH',
              url: lease.product.officialUrl,
            }
          : {
              productId: lease.product.id,
              kind: 'SEARCH',
              trigger: 'USER_RESEARCH',
              query: lease.product.modelNumber ?? lease.product.name,
            },
        dedupeKey: `product-refresh:${lease.product.id}`,
      });

      return {
        productId: lease.product.id,
        state: lease.product.refresh.state,
        lockedUntil,
        jobId: job.id,
      };
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : String(err);
      await this.catalogDomain.releaseProductRefreshState(
        lease.product.id,
        'FAILED',
        errorMessage.slice(0, 500),
      );
      throw err;
    }
  }

  async executeQueuedJob(job: JobDto): Promise<void> {
    if (job.type !== 'REFRESH_LISTING') {
      return;
    }

    try {
      if (job.payload.url) {
        await this.ingestUrl({
          url: job.payload.url,
          country: 'BD',
          currency: 'BDT',
          trigger: job.payload.trigger ?? 'SCHEDULED',
        });
      } else if (
        job.payload.kind === 'SEARCH' &&
        job.payload.query &&
        this.searchPort.isConfigured()
      ) {
        const source = job.payload.sourceId
          ? await this.sources.findById(job.payload.sourceId)
          : null;
        const hits = await this.searchPort.search(job.payload.query, {
          limit: 3,
          ...(source ? { includeDomains: [source.domain] } : {}),
        });
        for (const hit of hits) {
          try {
            await this.ingestUrl({
              url: hit.url,
              country: 'BD',
              currency: 'BDT',
              trigger: job.payload.trigger ?? 'SCHEDULED',
            });
          } catch (err) {
            if (err instanceof DomainError) {
              continue;
            }
            throw err;
          }
        }
      }

      if (job.payload.productId) {
        await this.catalogDomain.releaseProductRefreshState(
          job.payload.productId,
          'IDLE',
        );
      }
    } catch (err) {
      if (job.payload.productId) {
        const errorMessage = err instanceof Error ? err.message : String(err);
        await this.catalogDomain.releaseProductRefreshState(
          job.payload.productId,
          'FAILED',
          errorMessage.slice(0, 500),
        );
      }
      throw err;
    }
  }
}
