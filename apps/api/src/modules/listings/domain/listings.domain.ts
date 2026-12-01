import { Injectable } from '@nestjs/common';
import type { Condition } from '@buywise/dtos';
import type {
  AdminListingQueryDto,
  ListingDto,
  PaginatedListingsDto,
  ProductListingsQueryDto,
  PublicListingItemDto,
} from '@buywise/dtos/listings';
import { TransactionService } from '#infra/database/transaction.service.js';
import { AdminAuditLogService } from '#modules/admin/domain/admin-audit-log.service.js';
import { CatalogEntityNotFoundError } from '#modules/catalog/catalog.errors.js';
import { ProductVariantRepository } from '#modules/catalog/repositories/product-variant/product-variant.repository.js';
import { ProductRepository } from '#modules/catalog/repositories/product/product.repository.js';
import { SourceRepository } from '#modules/ingestion/repositories/source/source.repository.js';
import {
  ListingNotFoundError,
  UnsafeOutboundUrlError,
} from '#modules/listings/listings.errors.js';
import {
  type ListingSnapshotForPrice,
  PricesDomain,
} from '#modules/prices/domain/prices.domain.js';
import { VariantPriceSummaryRepository } from '#modules/prices/repositories/variant-price-summary/variant-price-summary.repository.js';
import { ListingRepository } from '../repositories/listing/listing.repository.js';
import { SellerRepository } from '../repositories/seller/seller.repository.js';

const TRACKING_PARAMS = new Set([
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'fbclid',
  'gclid',
  'ref',
]);

export function stripTrackingParams(rawUrl: string): string {
  const url = new URL(rawUrl);
  for (const key of Array.from(url.searchParams.keys())) {
    if (TRACKING_PARAMS.has(key.toLowerCase())) {
      url.searchParams.delete(key);
    }
  }
  return url.toString();
}

export function assertSafeHttpUrl(rawUrl: string): string {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new UnsafeOutboundUrlError();
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new UnsafeOutboundUrlError();
  }
  return parsed.toString();
}

@Injectable()
export class ListingsDomain {
  constructor(
    private readonly listings: ListingRepository,
    private readonly sellers: SellerRepository,
    private readonly sources: SourceRepository,
    private readonly products: ProductRepository,
    private readonly variants: ProductVariantRepository,
    private readonly summaries: VariantPriceSummaryRepository,
    private readonly pricesDomain: PricesDomain,
    private readonly auditLog: AdminAuditLogService,
    private readonly tx: TransactionService,
  ) {}

  async getProductListings(
    productIdOrSlug: string,
    query: ProductListingsQueryDto,
  ): Promise<{ productId: string; items: PublicListingItemDto[] }> {
    const product = await this.products.findByIdOrSlug(productIdOrSlug);
    if (!product) {
      throw new CatalogEntityNotFoundError('Product', productIdOrSlug);
    }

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
          const summary = await this.summaries.findOne({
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
    const source = await this.sources.findById(listing.sourceId);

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
    return this.tx.withTransaction(async (session) => {
      const existing = await this.listings.findById(listingId, session);
      if (!existing) {
        throw new ListingNotFoundError(listingId);
      }
      const variant = await this.variants.findById(variantId, session);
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
        session,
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
        session,
      );
      return updated;
    });
  }

  async rejectMatch(
    listingId: string,
    reason: string | undefined,
    actorUserId: string,
  ): Promise<ListingDto> {
    return this.tx.withTransaction(async (session) => {
      const existing = await this.listings.findById(listingId, session);
      if (!existing) {
        throw new ListingNotFoundError(listingId);
      }
      const updated = await this.listings.rejectMatch(
        listingId,
        { decidedBy: actorUserId, reason },
        session,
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
        session,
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

  async runDailyPriceRollup(dateIso = new Date().toISOString()): Promise<{
    variantsProcessed: number;
  }> {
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
      await this.pricesDomain.rollupVariantDay({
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
    return this.tx.withTransaction(async (session) => {
      const existing = await this.listings.findById(listingId, session);
      if (!existing) {
        throw new ListingNotFoundError(listingId);
      }
      const updated = await this.listings.setStatus(listingId, status, session);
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
        session,
      );
      return updated;
    });
  }
}
