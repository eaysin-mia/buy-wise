import { Test } from '@nestjs/testing';
import type { ListingDto } from '@buywise/dtos/listings';
import type { SourceDto } from '@buywise/dtos/sources';
import type { ClientSession } from 'mongoose';
import { describe, expect, it, vi } from 'vitest';
import { TransactionService } from '#infra/database/transaction.service.js';
import { AdminAuditLogService } from '#modules/admin/domain/admin-audit-log.service.js';
import { ProductVariantRepository } from '#modules/catalog/repositories/product-variant/product-variant.repository.js';
import { ProductRepository } from '#modules/catalog/repositories/product/product.repository.js';
import { SourceRepository } from '#modules/ingestion/repositories/source/source.repository.js';
import { UnsafeOutboundUrlError } from '#modules/listings/listings.errors.js';
import { PricesDomain } from '#modules/prices/domain/prices.domain.js';
import { VariantPriceSummaryRepository } from '#modules/prices/repositories/variant-price-summary/variant-price-summary.repository.js';
import {
  ListingsDomain,
  stripTrackingParams,
} from '../domain/listings.domain.js';
import { ListingRepository } from '../repositories/listing/listing.repository.js';
import { SellerRepository } from '../repositories/seller/seller.repository.js';

function makeListing(overrides: Partial<ListingDto> = {}): ListingDto {
  return {
    id: '507f1f77bcf86cd799439011',
    listingKey: 's|sel|1',
    sourceId: '507f1f77bcf86cd799439012',
    sellerId: '507f1f77bcf86cd799439013',
    url: 'https://shop.example.com/item?utm_source=x',
    canonicalUrl: 'https://shop.example.com/item',
    isAffiliate: false,
    title: 'Sony WH-1000XM5',
    productId: '507f1f77bcf86cd799439014',
    variantId: '507f1f77bcf86cd799439015',
    match: {
      result: 'SAME_PRODUCT',
      state: 'NEEDS_REVIEW',
      method: 'TITLE_SIMILARITY',
      confidence: 0.85,
      reasons: [],
    },
    condition: 'NEW',
    country: 'BD',
    currency: 'BDT',
    current: {
      priceMinor: 3200000,
      availability: 'IN_STOCK',
      lastChangedAt: '2026-01-01T00:00:00.000Z',
    },
    flags: [],
    status: 'ACTIVE',
    firstSeenAt: '2026-01-01T00:00:00.000Z',
    lastCheckedAt: '2026-01-01T00:00:00.000Z',
    lastSeenAt: '2026-01-01T00:00:00.000Z',
    nextCheckAt: '2026-01-02T00:00:00.000Z',
    failCount: 0,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

async function createDomain(mocks: {
  listings?: Partial<ListingRepository>;
  sources?: Partial<SourceRepository>;
  auditLog?: Partial<AdminAuditLogService>;
  tx?: Partial<TransactionService>;
}): Promise<ListingsDomain> {
  const moduleRef = await Test.createTestingModule({
    providers: [
      ListingsDomain,
      { provide: ListingRepository, useValue: mocks.listings ?? {} },
      { provide: SellerRepository, useValue: {} },
      { provide: SourceRepository, useValue: mocks.sources ?? {} },
      { provide: ProductRepository, useValue: {} },
      { provide: ProductVariantRepository, useValue: {} },
      { provide: VariantPriceSummaryRepository, useValue: {} },
      { provide: PricesDomain, useValue: {} },
      {
        provide: AdminAuditLogService,
        useValue: mocks.auditLog ?? { record: vi.fn() },
      },
      { provide: TransactionService, useValue: mocks.tx ?? {} },
    ],
  }).compile();
  return moduleRef.get(ListingsDomain);
}

describe('ListingsDomain', () => {
  it('strips tracking query params from URLs', () => {
    expect(
      stripTrackingParams(
        'https://shop.example.com/p/1?utm_source=fb&color=black&fbclid=123',
      ),
    ).toBe('https://shop.example.com/p/1?color=black');
  });

  it('resolves outbound URL using affiliate template when enabled and falls back to canonicalUrl when disabled', async () => {
    const listing = makeListing();
    let affiliateEnabled = true;

    const domain = await createDomain({
      listings: { findById: vi.fn(async () => listing) },
      sources: {
        findById: vi.fn(async (): Promise<SourceDto> => ({
          id: listing.sourceId,
          key: 'daraz-bd',
          name: 'Daraz BD',
          type: 'MARKETPLACE',
          domain: 'daraz.com.bd',
          baseUrl: 'https://www.daraz.com.bd',
          countries: ['BD'],
          ingestion: 'WEB_PAGE',
          adapterKey: 'daraz-bd',
          capabilities: ['LISTINGS'],
          trust: {},
          policy: {
            respectsRobotsTxt: true,
            rateLimitPerMinute: 30,
            storeFullText: false,
            maxExcerptChars: 500,
            imageRights: 'LINK_ONLY',
          },
          affiliate: {
            enabled: affiliateEnabled,
            linkTemplate: 'https://aff.example.com/go?u={url}',
          },
          health: { consecutiveFailures: 0 },
          status: 'ACTIVE',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        })),
      },
    });

    const affUrl = await domain.resolveOutboundUrl(listing.id);
    expect(affUrl).toBe(
      'https://aff.example.com/go?u=https%3A%2F%2Fshop.example.com%2Fitem',
    );

    affiliateEnabled = false;
    const directUrl = await domain.resolveOutboundUrl(listing.id);
    expect(directUrl).toBe('https://shop.example.com/item');
  });

  it('rejects non-http(s) outbound URLs', async () => {
    const listing = makeListing({ canonicalUrl: 'javascript:alert(1)' });
    const domain = await createDomain({
      listings: { findById: vi.fn(async () => listing) },
      sources: { findById: vi.fn(async () => null) },
    });

    await expect(domain.resolveOutboundUrl(listing.id)).rejects.toThrow(
      UnsafeOutboundUrlError,
    );
  });

  it('blocks a listing and logs LISTING_BLOCK audit entry', async () => {
    const listing = makeListing();
    const record = vi.fn(async () => ({
      id: 'audit-1',
      actorUserId: 'editor-1',
      action: 'LISTING_BLOCK' as const,
      targetType: 'LISTING' as const,
      targetId: listing.id,
      summary: 'Blocked',
      createdAt: '2026-01-01T00:00:00.000Z',
    }));

    const domain = await createDomain({
      listings: {
        findById: vi.fn(async () => listing),
        setStatus: vi.fn(async () => ({
          ...listing,
          status: 'BLOCKED' as const,
        })),
      },
      auditLog: { record },
      tx: {
        withTransaction: async <T>(
          fn: (s: ClientSession) => Promise<T>,
        ): Promise<T> => fn({} as ClientSession),
      },
    });

    const res = await domain.blockListing(listing.id, 'editor-1');
    expect(res.status).toBe('BLOCKED');
    expect(record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'LISTING_BLOCK',
        targetId: listing.id,
      }),
      expect.anything(),
    );
  });
});
