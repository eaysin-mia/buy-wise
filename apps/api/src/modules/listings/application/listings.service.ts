import { Injectable } from '@nestjs/common';
import type { Condition } from '@buywise/dtos';
import type {
  AdminListingQueryDto,
  ListingDto,
  PaginatedListingsDto,
  ProductListingsQueryDto,
  PublicListingItemDto,
  SellerDto,
} from '@buywise/dtos/listings';
import type {
  DailyPriceRollupResultDto,
  SourceDto,
} from '@buywise/dtos/sources';
import {
  type TransactionContext,
  TransactionService,
} from '#infra/database/transaction.service.js';
import { AdminAuditLogService } from '#modules/admin/application/admin-audit-log.service.js';
import { CatalogService } from '#modules/catalog/application/catalog.service.js';
import { CatalogEntityNotFoundError } from '#modules/catalog/domain/catalog.errors.js';
import { SourcesService } from '#modules/ingestion/application/sources.service.js';
import {
  type ListingSnapshotForPrice,
  PricesService,
} from '#modules/prices/application/prices.service.js';
import { ListingNotFoundError } from '../domain/listings.errors.js';
import {
  assertSafeHttpUrl,
  mapSourceTypeToSellerType,
  slugifySeller,
} from '../domain/outbound-url.rules.js';
import {
  ListingRepository,
  type UpsertIngestedListingInput,
} from '../repositories/listing/listing.repository.js';
import { SellerRepository } from '../repositories/seller/seller.repository.js';

@Injectable()
export class ListingsService {
  constructor(
    private readonly listings: ListingRepository,
    private readonly sellers: SellerRepository,
    private readonly sourcesService: SourcesService,
    private readonly catalog: CatalogService,
    private readonly pricesService: PricesService,
    private readonly auditLog: AdminAuditLogService,
    private readonly tx: TransactionService,
  ) {}

  allocateListingId(): string {
    return this.listings.nextId();
  }

  findByListingKey(
    listingKey: string,
    tx?: TransactionContext,
  ): Promise<ListingDto | null> {
    return this.listings.findByListingKey(listingKey, tx);
  }

  findOrCreateSellerForSource(
    input: {
      sellerName: string;
      sellerUrl?: string;
      source: SourceDto;
      country: string;
    },
    tx?: TransactionContext,
  ): Promise<SellerDto> {
    return this.sellers.findOrCreateForSource(
      {
        name: input.sellerName,
        slug: slugifySeller(input.sellerName, input.source.key),
        type: mapSourceTypeToSellerType(input.source.type),
        sourceId: input.source.id,
        domain: input.source.domain,
        url: input.sellerUrl ?? input.source.baseUrl,
        countries: [input.country],
        authorizedForBrandIds: [],
        status: 'ACTIVE',
      },
      tx,
    );
  }

  upsertIngestedListing(
    input: UpsertIngestedListingInput,
    tx?: TransactionContext,
  ): Promise<ListingDto> {
    return this.listings.upsertIngested(input, tx);
  }

  async getProductListings(
    productIdOrSlug: string,
    query: ProductListingsQueryDto,
  ): Promise<{ productId: string; items: PublicListingItemDto[] }> {
    const product = await this.catalog.getProductEntity(productIdOrSlug);

    const rawListings = await this.listings.findForProduct(product.id, query);
    const sellerIds = [...new Set(rawListings.map((l) => l.sellerId))];
    const sellerList = await this.sellers.findByIds(sellerIds);
    const sellerById = new Map(sellerList.map((s) => [s.id, s]));

    const filtered = query.sellerType
      ? rawListings.filter(
          (l) => sellerById.get(l.sellerId)?.type === query.sellerType,
        )
      : rawListings;

    if (query.sort === 'seller') {
      filtered.sort((a, b) => {
        const nameA = sellerById.get(a.sellerId)?.name ?? '';
        const nameB = sellerById.get(b.sellerId)?.name ?? '';
        return nameA.localeCompare(nameB);
      });
    }

    const newLowestCache = new Map<string, number | undefined>();
    const items: PublicListingItemDto[] = [];

    for (const listing of filtered) {
      let savingsVsNewMinor: number | undefined;
      if (
        listing.condition !== 'NEW' &&
        listing.variantId &&
        listing.current.priceMinor !== undefined
      ) {
        const cacheKey = `${listing.variantId}|${listing.country}|${listing.currency}`;
        if (!newLowestCache.has(cacheKey)) {
          const summary = await this.pricesService.findVariantPriceSummary({
            variantId: listing.variantId,
            country: listing.country,
            currency: listing.currency,
            condition: 'NEW',
          });
          newLowestCache.set(cacheKey, summary?.currentLowest?.priceMinor);
        }
        const newLowest = newLowestCache.get(cacheKey);
        if (newLowest !== undefined && newLowest > listing.current.priceMinor) {
          savingsVsNewMinor = newLowest - listing.current.priceMinor;
        }
      }

      items.push({
        ...listing,
        outPath: `/v1/out/${listing.id}`,
        ...(savingsVsNewMinor !== undefined ? { savingsVsNewMinor } : {}),
      });
    }

    return { productId: product.id, items };
  }

  async resolveOutboundUrl(listingId: string): Promise<string> {
    const listing = await this.listings.findById(listingId);
    if (!listing || listing.status !== 'ACTIVE') {
      throw new ListingNotFoundError(listingId);
    }
    const source = await this.sourcesService.findSourceById(listing.sourceId);

    let target = listing.canonicalUrl;
    if (source?.affiliate.enabled) {
      if (listing.outboundUrl) {
        target = listing.outboundUrl;
      } else if (source.affiliate.linkTemplate) {
        target = source.affiliate.linkTemplate.replaceAll(
          '{url}',
          encodeURIComponent(listing.canonicalUrl),
        );
      }
    }

    return assertSafeHttpUrl(target);
  }

  async listAdminQueue(
    query: AdminListingQueryDto,
  ): Promise<PaginatedListingsDto> {
    return this.listings.listAdminQueue(query);
  }

  async confirmMatch(
    listingId: string,
    variantId: string,
    actorUserId: string,
  ): Promise<ListingDto> {
    return this.tx.withTransaction(async (tx) => {
      const existing = await this.listings.findById(listingId, tx);
      if (!existing) {
        throw new ListingNotFoundError(listingId);
      }
      const variant = await this.catalog.findVariantById(variantId, tx);
      if (!variant) {
        throw new CatalogEntityNotFoundError('ProductVariant', variantId);
      }
      const updated = await this.listings.confirmMatch(
        listingId,
        {
          productId: variant.productId,
          variantId: variant.id,
          decidedBy: actorUserId,
        },
        tx,
      );
      if (!updated) throw new ListingNotFoundError(listingId);

      await this.auditLog.record(
        {
          actorUserId,
          action: 'LISTING_REMATCH',
          targetType: 'LISTING',
          targetId: updated.id,
          summary: `Confirmed listing match to variant ${variant.id}`,
          before: {
            variantId: existing.variantId,
            state: existing.match.state,
          },
          after: { variantId: updated.variantId, state: updated.match.state },
        },
        tx,
      );
      return updated;
    });
  }

  async rejectMatch(
    listingId: string,
    reason: string | undefined,
    actorUserId: string,
  ): Promise<ListingDto> {
    return this.tx.withTransaction(async (tx) => {
      const existing = await this.listings.findById(listingId, tx);
      if (!existing) {
        throw new ListingNotFoundError(listingId);
      }
      const updated = await this.listings.rejectMatch(
        listingId,
        { decidedBy: actorUserId, reason },
        tx,
      );
      if (!updated) throw new ListingNotFoundError(listingId);

      await this.auditLog.record(
        {
          actorUserId,
          action: 'LISTING_REMATCH',
          targetType: 'LISTING',
          targetId: updated.id,
          summary: `Rejected listing match${reason ? `: ${reason}` : ''}`,
          before: {
            variantId: existing.variantId,
            state: existing.match.state,
          },
          after: { state: updated.match.state },
        },
        tx,
      );
      return updated;
    });
  }

  async blockListing(
    listingId: string,
    actorUserId: string,
  ): Promise<ListingDto> {
    return this.setListingStatus(
      listingId,
      'BLOCKED',
      'LISTING_BLOCK',
      actorUserId,
    );
  }

  async unblockListing(
    listingId: string,
    actorUserId: string,
  ): Promise<ListingDto> {
    return this.setListingStatus(
      listingId,
      'ACTIVE',
      'LISTING_UNBLOCK',
      actorUserId,
    );
  }

  async runDailyPriceRollup(
    dateIso = new Date().toISOString(),
  ): Promise<DailyPriceRollupResultDto> {
    const offers = await this.listings.findActiveMatchedOffers();
    const groups = new Map<
      string,
      {
        variantId: string;
        productId: string;
        country: string;
        currency: string;
        condition: Condition;
        snapshots: ListingSnapshotForPrice[];
      }
    >();

    for (const offer of offers) {
      if (!offer.productId || !offer.variantId) continue;
      const key = `${offer.variantId}|${offer.country}|${offer.currency}|${offer.condition}`;
      const existing = groups.get(key) ?? {
        variantId: offer.variantId,
        productId: offer.productId,
        country: offer.country,
        currency: offer.currency,
        condition: offer.condition,
        snapshots: [],
      };
      existing.snapshots.push({
        listingId: offer.id,
        sellerId: offer.sellerId,
        productId: offer.productId,
        variantId: offer.variantId,
        country: offer.country,
        currency: offer.currency,
        condition: offer.condition,
        priceMinor: offer.current.priceMinor,
        listPriceMinor: offer.current.listPriceMinor,
        shippingMinor: offer.current.shippingMinor,
        estimatedTotalMinor: offer.current.estimatedTotalMinor,
        availability: offer.current.availability,
        taxIncluded: offer.current.taxIncluded,
        observedAt: offer.current.lastChangedAt,
      });
      groups.set(key, existing);
    }

    let variantsProcessed = 0;
    for (const group of groups.values()) {
      await this.pricesService.rollupVariantDay({
        variantId: group.variantId,
        productId: group.productId,
        country: group.country,
        currency: group.currency,
        condition: group.condition,
        dateIso,
        offers: group.snapshots,
      });
      variantsProcessed += 1;
    }

    return { variantsProcessed };
  }

  private async setListingStatus(
    listingId: string,
    status: 'ACTIVE' | 'BLOCKED',
    action: 'LISTING_BLOCK' | 'LISTING_UNBLOCK',
    actorUserId: string,
  ): Promise<ListingDto> {
    return this.tx.withTransaction(async (tx) => {
      const existing = await this.listings.findById(listingId, tx);
      if (!existing) {
        throw new ListingNotFoundError(listingId);
      }
      const updated = await this.listings.setStatus(listingId, status, tx);
      if (!updated) throw new ListingNotFoundError(listingId);

      await this.auditLog.record(
        {
          actorUserId,
          action,
          targetType: 'LISTING',
          targetId: updated.id,
          summary: `Set listing status to ${status}`,
          before: { status: existing.status },
          after: { status: updated.status },
        },
        tx,
      );
      return updated;
    });
  }
}
