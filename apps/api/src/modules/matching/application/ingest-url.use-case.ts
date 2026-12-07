import { Injectable } from '@nestjs/common';
import type { RunTrigger } from '@buywise/dtos';
import type { CreateEvidenceDto } from '@buywise/dtos/evidence';
import type { EntityMatchDecisionDto } from '@buywise/dtos/matching';
import type { ParsedPageOfferDto, SourceDto } from '@buywise/dtos/sources';
import { TransactionService } from '#infra/database/transaction.service.js';
import { stripTrackingParams } from '#infra/http/url-utils.js';
import { SafeFetcher } from '#infra/safe-fetcher.service.js';
import { CatalogService } from '#modules/catalog/application/catalog.service.js';
import { EvidenceService } from '#modules/evidence/application/evidence.service.js';
import { SourcesService } from '#modules/ingestion/application/sources.service.js';
import { parseJsonLdProductPage } from '#modules/ingestion/domain/jsonld-product.parser.js';
import { ListingsService } from '#modules/listings/application/listings.service.js';
import { PricesService } from '#modules/prices/application/prices.service.js';
import {
  InvalidIngestionUrlError,
  UnsupportedSourceDomainError,
  UpstreamPageFetchError,
} from '../domain/matching.errors.js';
import { EntityMatchingService } from './entity-matching.service.js';

@Injectable()
export class IngestUrlUseCase {
  constructor(
    private readonly entityMatching: EntityMatchingService,
    private readonly catalogService: CatalogService,
    private readonly sourcesService: SourcesService,
    private readonly listingsService: ListingsService,
    private readonly pricesService: PricesService,
    private readonly evidenceService: EvidenceService,
    private readonly safeFetcher: SafeFetcher,
    private readonly tx: TransactionService,
  ) {}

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
      throw new InvalidIngestionUrlError(input.url);
    }

    const source = await this.sourcesService.findActiveByHostname(
      parsedUrl.hostname,
    );
    if (!source) {
      throw new UnsupportedSourceDomainError(parsedUrl.hostname);
    }

    const startedAtMs = Date.now();
    const startedAtIso = new Date(startedAtMs).toISOString();
    const cleanedUrl = stripTrackingParams(parsedUrl.toString());

    try {
      const response = await this.safeFetcher.fetch(cleanedUrl, {
        allowedHosts: [source.domain],
        respectsRobotsTxt: source.policy.respectsRobotsTxt,
        rateLimitPerMinute: source.policy.rateLimitPerMinute,
      });

      if (response.status < 200 || response.status >= 300) {
        throw new UpstreamPageFetchError(response.status);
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
        await this.sourcesService.recordRun({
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
          durationMs: Date.now() - startedAtMs,
          startedAtIso,
          finishedAtIso: new Date().toISOString(),
        });
        await this.sourcesService.recordRunOutcome(source.id, {
          success: true,
        });
        return { source, offer: null, decision: null };
      }

      let decision = await this.entityMatching.matchCandidate({
        sourceId: source.id,
        title: offer.title,
        brandName: offer.brandName,
        modelNumber: offer.modelNumber,
        condition: offer.condition,
        identifiers: offer.identifiers,
        attributes: offer.attributes,
      });

      if (decision.rejected) {
        await this.sourcesService.recordRun({
          sourceId: source.id,
          kind: 'LISTING_REFRESH',
          trigger: input.trigger ?? 'USER_RESEARCH',
          target: { query: cleanedUrl },
          status: 'SUCCEEDED',
          counts: { fetched: 1, parsed: 1, rejected: 1 },
          durationMs: Date.now() - startedAtMs,
          startedAtIso,
          finishedAtIso: new Date().toISOString(),
        });
        await this.sourcesService.recordRunOutcome(source.id, {
          success: true,
        });
        return { source, offer, decision };
      }

      if (
        !decision.productId &&
        offer.priceMinor !== undefined &&
        offer.priceMinor > 0 &&
        offer.brandName
      ) {
        const autoCataloged =
          await this.catalogService.ensureAutoCatalogProduct({
            title: offer.title,
            brandName: offer.brandName,
            modelNumber: offer.modelNumber,
            imageUrls: offer.imageUrls,
            officialUrl: offer.canonicalUrl,
            attributes: offer.attributes,
            identifiers: offer.identifiers,
            sourceId: source.id,
          });
        if (autoCataloged) {
          decision = {
            ...decision,
            productId: autoCataloged.product.id,
            variantId: autoCataloged.variantId,
            result: 'SAME_PRODUCT',
            state: 'AUTO_ACCEPTED',
            reasons: [
              ...decision.reasons,
              autoCataloged.created
                ? 'Auto-cataloged canonical product from verified retailer offer'
                : 'Matched canonical product after auto-catalog lookup',
            ],
          };
        }
      }

      const { savedListing, createdNew } = await this.tx.withTransaction(
        async (tx) => {
          const seller = await this.listingsService.findOrCreateSellerForSource(
            {
              sellerName: offer.sellerName,
              sellerUrl: offer.sellerUrl,
              source,
              country: offer.country,
            },
            tx,
          );

          const listingKey = `${source.id}|${seller.id}|${offer.sku ?? offer.canonicalUrl}`;
          const existingListing = await this.listingsService.findByListingKey(
            listingKey,
            tx,
          );
          const listingId =
            existingListing?.id ?? this.listingsService.allocateListingId();

          const obsResult = await this.pricesService.recordObservationIfChanged(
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
            tx,
          );

          const combinedFlags = [...decision.flags];
          if (obsResult.check.addFlag) {
            combinedFlags.push(obsResult.check.addFlag);
          }

          const upserted = await this.listingsService.upsertIngestedListing(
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
            tx,
          );

          if (decision.productId) {
            const specItems: CreateEvidenceDto[] = offer.specs
              .slice(0, 19)
              .map((spec) => ({
                subject: 'SPECIFICATION',
                subjectKey: spec.key,
                productId: decision.productId,
                ...(decision.variantId
                  ? { variantId: decision.variantId }
                  : {}),
                sellerId: seller.id,
                listingId: upserted.id,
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
              }));

            const evidenceBatch: CreateEvidenceDto[] = [...specItems];
            if (offer.priceMinor !== undefined && offer.priceMinor > 0) {
              evidenceBatch.push({
                subject: 'PRICE',
                subjectKey: `price_${offer.currency.toLowerCase()}`,
                productId: decision.productId,
                ...(decision.variantId
                  ? { variantId: decision.variantId }
                  : {}),
                sellerId: seller.id,
                listingId: upserted.id,
                sourceId: source.id,
                sourceType: source.type,
                url: offer.canonicalUrl,
                title: offer.title,
                claimKind: 'SOURCE_CLAIM',
                claim:
                  `${offer.sellerName} listed ${offer.title} at ${offer.currency} ${(offer.priceMinor / 100).toLocaleString('en-US')} (${offer.availability})`.slice(
                    0,
                    500,
                  ),
                value: {
                  type: 'TEXT',
                  text: `${offer.currency} ${(offer.priceMinor / 100).toLocaleString('en-US')}`,
                  rawText: `${offer.currency} ${offer.priceMinor / 100}`,
                },
                confidence: source.trust.PRICE ?? 0.85,
                observedAt: offer.snapshot.fetchedAt,
                snapshot: {
                  contentHash: offer.snapshot.contentHash,
                  fetchedAt: offer.snapshot.fetchedAt,
                },
                extractedBy: 'PARSER',
              });
            }

            if (evidenceBatch.length > 0) {
              await this.evidenceService.recordSpecEvidenceBatch(
                evidenceBatch,
                tx,
              );
            }
          }

          return {
            savedListing: upserted,
            createdNew: !existingListing,
          };
        },
      );

      if (
        decision.productId &&
        decision.variantId &&
        offer.priceMinor !== undefined &&
        offer.priceMinor > 0 &&
        typeof this.pricesService.rollupVariantDay === 'function'
      ) {
        await this.pricesService.rollupVariantDay({
          variantId: decision.variantId,
          productId: decision.productId,
          country: offer.country,
          currency: offer.currency,
          condition: offer.condition,
          dateIso: offer.snapshot.fetchedAt,
          offers: [
            {
              listingId: savedListing.id,
              sellerId: savedListing.sellerId,
              productId: decision.productId,
              variantId: decision.variantId,
              country: offer.country,
              currency: offer.currency,
              condition: offer.condition,
              priceMinor: offer.priceMinor,
              listPriceMinor: offer.listPriceMinor,
              shippingMinor: offer.shippingMinor,
              estimatedTotalMinor: savedListing.current.estimatedTotalMinor,
              availability: offer.availability,
              observedAt: offer.snapshot.fetchedAt,
            },
          ],
        });
      }

      await this.sourcesService.recordRun({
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
        durationMs: Date.now() - startedAtMs,
        startedAtIso,
        finishedAtIso: new Date().toISOString(),
      });
      await this.sourcesService.recordRunOutcome(source.id, { success: true });

      return { source, offer, decision, listingId: savedListing.id };
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : String(err);
      await this.sourcesService.recordRun({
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
        durationMs: Date.now() - startedAtMs,
        startedAtIso,
        finishedAtIso: new Date().toISOString(),
      });
      await this.sourcesService.recordRunOutcome(source.id, {
        success: false,
        errorMessage,
      });
      throw err;
    }
  }
}
