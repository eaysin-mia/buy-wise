import { Test } from '@nestjs/testing';
import type {
  BrandDto,
  ProductDto,
  ProductVariantDto,
} from '@buywise/dtos/catalog';
import type { SourceDto } from '@buywise/dtos/sources';
import type { ClientSession } from 'mongoose';
import { describe, expect, it, vi } from 'vitest';
import { TransactionService } from '#infra/database/transaction.service.js';
import { DomainError } from '#infra/http/http-exception.filter.js';
import { RateLimitExceededError } from '#infra/infra.errors.js';
import { RateLimitService } from '#infra/rate-limit/rate-limit.service.js';
import { SafeFetcher } from '#infra/safe-fetcher.service.js';
import { CatalogDomain } from '#modules/catalog/domain/catalog.domain.js';
import { BrandRepository } from '#modules/catalog/repositories/brand/brand.repository.js';
import { ProductIdentifierRepository } from '#modules/catalog/repositories/product-identifier/product-identifier.repository.js';
import { ProductVariantRepository } from '#modules/catalog/repositories/product-variant/product-variant.repository.js';
import { ProductRepository } from '#modules/catalog/repositories/product/product.repository.js';
import { EvidenceDomain } from '#modules/evidence/domain/evidence.domain.js';
import { SourcesDomain } from '#modules/ingestion/domain/sources.domain.js';
import { IngestionRunRepository } from '#modules/ingestion/repositories/ingestion-run/ingestion-run.repository.js';
import { JobRepository } from '#modules/ingestion/repositories/job/job.repository.js';
import { SourceRepository } from '#modules/ingestion/repositories/source/source.repository.js';
import { SEARCH_PORT } from '#modules/ingestion/search/search.port.js';
import { ListingRepository } from '#modules/listings/repositories/listing/listing.repository.js';
import { SellerRepository } from '#modules/listings/repositories/seller/seller.repository.js';
import { PricesDomain } from '#modules/prices/domain/prices.domain.js';
import { MatchingDomain } from '../domain/matching.domain.js';

const NOW = '2026-12-01T00:00:00.000Z';
const SOURCE_ID = '65f1a2b3c4d5e6f7a8b9c011';
const SELLER_ID = '65f1a2b3c4d5e6f7a8b9c012';
const PRODUCT_ID = '65f1a2b3c4d5e6f7a8b9c013';
const VARIANT_ID = '65f1a2b3c4d5e6f7a8b9c014';
const LISTING_ID = '65f1a2b3c4d5e6f7a8b9c015';

function makeSource(overrides: Partial<SourceDto> = {}): SourceDto {
  return {
    id: SOURCE_ID,
    key: 'startech-bd',
    name: 'StarTech BD',
    type: 'RETAILER',
    domain: 'startech.com.bd',
    baseUrl: 'https://www.startech.com.bd',
    countries: ['BD'],
    ingestion: 'WEB_PAGE',
    adapterKey: 'jsonld',
    capabilities: ['PRODUCT', 'LISTINGS'],
    trust: { SPECIFICATION: 0.8 },
    policy: {
      respectsRobotsTxt: true,
      rateLimitPerMinute: 30,
      storeFullText: false,
      maxExcerptChars: 500,
      imageRights: 'LINK_ONLY',
    },
    affiliate: { enabled: false },
    health: { consecutiveFailures: 0 },
    status: 'ACTIVE',
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

function makeProduct(overrides: Partial<ProductDto> = {}): ProductDto {
  return {
    id: PRODUCT_ID,
    brandId: '65f1a2b3c4d5e6f7a8b9c002',
    categoryId: '65f1a2b3c4d5e6f7a8b9c003',
    name: 'WH-1000XM5',
    normalizedName: 'wh-1000xm5',
    slug: 'sony-wh-1000xm5',
    aliases: [],
    searchText: 'Sony WH-1000XM5',
    modelNumber: 'WH1000XM5/B',
    lifecycle: { stage: 'CURRENT' },
    images: [],
    specs: [],
    defaultVariantId: VARIANT_ID,
    variantCount: 1,
    freshness: {},
    refresh: { state: 'IDLE' },
    origin: 'ADMIN',
    status: 'ACTIVE',
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

function makeVariant(): ProductVariantDto {
  return {
    id: VARIANT_ID,
    productId: PRODUCT_ID,
    variantKey: 'default',
    label: 'Default',
    options: [],
    isDefault: true,
    isBundle: false,
    specOverrides: [],
    images: [],
    status: 'ACTIVE',
    createdAt: NOW,
    updatedAt: NOW,
  };
}

function makeBrand(): BrandDto {
  return {
    id: '65f1a2b3c4d5e6f7a8b9c002',
    name: 'Sony',
    normalizedName: 'sony',
    slug: 'sony',
    aliases: [],
    status: 'ACTIVE',
    createdAt: NOW,
    updatedAt: NOW,
  };
}

describe('MatchingDomain', () => {
  async function createDomain(mocks: {
    findActiveByHostname?: SourceRepository['findActiveByHostname'];
    safeFetch?: SafeFetcher['fetch'];
    recordObservationIfChanged?: PricesDomain['recordObservationIfChanged'];
    upsertIngested?: ListingRepository['upsertIngested'];
    recordEvidence?: EvidenceDomain['recordEvidence'];
    runsCreate?: IngestionRunRepository['create'];
    recordRunOutcome?: SourcesDomain['recordRunOutcome'];
    claimProductRefreshLease?: CatalogDomain['claimProductRefreshLease'];
    releaseProductRefreshState?: CatalogDomain['releaseProductRefreshState'];
    enqueueJob?: JobRepository['enqueue'];
    consumeRateLimit?: RateLimitService['consume'];
  }) {
    const fakeSession = {} as ClientSession;
    const moduleRef = await Test.createTestingModule({
      providers: [
        MatchingDomain,
        {
          provide: ProductRepository,
          useValue: {
            findById: vi.fn(async () => makeProduct()),
            findByIdOrSlug: vi.fn(async () => makeProduct()),
            searchActiveCandidates: vi.fn(async () => [makeProduct()]),
          },
        },
        {
          provide: ProductVariantRepository,
          useValue: {
            findByProduct: vi.fn(async () => [makeVariant()]),
          },
        },
        {
          provide: ProductIdentifierRepository,
          useValue: {
            findByScopedValue: vi.fn(async () => null),
          },
        },
        {
          provide: BrandRepository,
          useValue: {
            findMany: vi.fn(async () => ({
              items: [makeBrand()],
              nextCursor: null,
            })),
          },
        },
        {
          provide: SourceRepository,
          useValue: {
            findActiveByHostname:
              mocks.findActiveByHostname ?? vi.fn(async () => null),
          },
        },
        {
          provide: SourcesDomain,
          useValue: {
            recordRunOutcome:
              mocks.recordRunOutcome ?? vi.fn(async () => makeSource()),
          },
        },
        {
          provide: IngestionRunRepository,
          useValue: {
            create: mocks.runsCreate ?? vi.fn(async () => ({})),
          },
        },
        {
          provide: JobRepository,
          useValue: {
            enqueue: mocks.enqueueJob ?? vi.fn(),
          },
        },
        {
          provide: SellerRepository,
          useValue: {
            findOrCreateForSource: vi.fn(async () => ({
              id: SELLER_ID,
              name: 'StarTech BD',
              normalizedName: 'startech bd',
              slug: 'startech-bd-startech-bd',
              type: 'RETAILER' as const,
              sourceId: SOURCE_ID,
              countries: ['BD'],
              authorizedForBrandIds: [],
              trust: {},
              status: 'ACTIVE' as const,
              createdAt: NOW,
              updatedAt: NOW,
            })),
          },
        },
        {
          provide: ListingRepository,
          useValue: {
            nextId: vi.fn(() => LISTING_ID),
            findByListingKey: vi.fn(async () => null),
            upsertIngested:
              mocks.upsertIngested ?? vi.fn(async () => ({ id: LISTING_ID })),
          },
        },
        {
          provide: PricesDomain,
          useValue: {
            recordObservationIfChanged:
              mocks.recordObservationIfChanged ??
              vi.fn(async () => ({
                recorded: true,
                check: {
                  isOutlier: false,
                  shouldUpdateListingCurrent: true,
                  clearFlagCodes: [],
                },
              })),
          },
        },
        {
          provide: EvidenceDomain,
          useValue: {
            recordEvidence: mocks.recordEvidence ?? vi.fn(async () => ({})),
          },
        },
        {
          provide: CatalogDomain,
          useValue: {
            claimProductRefreshLease: mocks.claimProductRefreshLease ?? vi.fn(),
            releaseProductRefreshState:
              mocks.releaseProductRefreshState ?? vi.fn(),
          },
        },
        {
          provide: SafeFetcher,
          useValue: {
            fetch: mocks.safeFetch ?? vi.fn(),
          },
        },
        {
          provide: TransactionService,
          useValue: {
            withTransaction: vi.fn(
              async <T>(fn: (s: ClientSession) => Promise<T>): Promise<T> =>
                fn(fakeSession),
            ),
          },
        },
        {
          provide: RateLimitService,
          useValue: {
            consume:
              mocks.consumeRateLimit ??
              vi.fn(async () => ({
                allowed: true,
                count: 1,
                limit: 1,
                remaining: 0,
                resetEpochSeconds: 1_800_000_000,
                retryAfterSeconds: 21_600,
              })),
          },
        },
        {
          provide: SEARCH_PORT,
          useValue: {
            name: 'mock-search',
            isConfigured: () => false,
            search: vi.fn(async () => []),
          },
        },
      ],
    }).compile();

    return moduleRef.get(MatchingDomain);
  }

  it('rejects unsupported URL domains without calling SafeFetcher', async () => {
    const safeFetch = vi.fn();
    const domain = await createDomain({
      findActiveByHostname: vi.fn(async () => null),
      safeFetch,
    });

    await expect(
      domain.resolveProduct({
        input: 'https://unknown-shop.example.com/item',
        inputType: 'URL',
        country: 'BD',
        currency: 'BDT',
      }),
    ).rejects.toThrow(DomainError);
    expect(safeFetch).not.toHaveBeenCalled();
  });

  it('ingests Schema.org JSON-LD from an allowlisted source URL and records listing, price, evidence, and run', async () => {
    const html = `
      <script type="application/ld+json">
      {
        "@type": "Product",
        "name": "Sony WH-1000XM5",
        "brand": "Sony",
        "model": "WH1000XM5/B",
        "additionalProperty": [
          { "name": "Driver Size", "value": "30 mm" }
        ],
        "offers": {
          "price": "38500",
          "priceCurrency": "BDT",
          "availability": "https://schema.org/InStock"
        }
      }
      </script>
    `;

    const upsertIngested = vi.fn(async () => ({
      id: LISTING_ID,
      listingKey: 'k',
      sourceId: SOURCE_ID,
      sellerId: SELLER_ID,
      url: 'https://www.startech.com.bd/sony-wh-1000xm5',
      canonicalUrl: 'https://www.startech.com.bd/sony-wh-1000xm5',
      isAffiliate: false,
      title: 'Sony WH-1000XM5',
      productId: PRODUCT_ID,
      variantId: VARIANT_ID,
      match: {
        result: 'SAME_PRODUCT' as const,
        state: 'AUTO_ACCEPTED' as const,
        method: 'MODEL_NUMBER' as const,
        confidence: 0.9,
        reasons: [],
      },
      condition: 'NEW' as const,
      country: 'BD',
      currency: 'BDT',
      current: {
        priceMinor: 3850000,
        availability: 'IN_STOCK' as const,
        lastChangedAt: NOW,
      },
      flags: [],
      status: 'ACTIVE' as const,
      firstSeenAt: NOW,
      lastCheckedAt: NOW,
      lastSeenAt: NOW,
      nextCheckAt: NOW,
      failCount: 0,
      createdAt: NOW,
      updatedAt: NOW,
    }));
    const recordObservationIfChanged = vi.fn(async () => ({
      recorded: true,
      check: {
        isOutlier: false,
        shouldUpdateListingCurrent: true,
        clearFlagCodes: [],
      },
    }));
    const recordEvidence = vi.fn(async () => ({
      id: '65f1a2b3c4d5e6f7a8b9c055',
      subject: 'SPECIFICATION' as const,
      sourceId: SOURCE_ID,
      sourceType: 'RETAILER' as const,
      url: 'https://www.startech.com.bd/sony-wh-1000xm5',
      claimKind: 'SOURCE_CLAIM' as const,
      claim: 'Driver Size: 30 mm',
      confidence: 0.8,
      status: 'ACTIVE' as const,
      observedAt: NOW,
      extractedBy: 'PARSER' as const,
      dedupeKey: 'dk',
      createdAt: NOW,
      updatedAt: NOW,
    }));
    const runsCreate = vi.fn(async () => ({
      id: '65f1a2b3c4d5e6f7a8b9c066',
      sourceId: SOURCE_ID,
      kind: 'LISTING_REFRESH' as const,
      trigger: 'USER_RESEARCH' as const,
      target: {},
      status: 'SUCCEEDED' as const,
      counts: {
        fetched: 1,
        parsed: 1,
        created: 1,
        updated: 0,
        unchanged: 0,
        rejected: 0,
        failed: 0,
      },
      errors: [],
      createdAt: NOW,
      expiresAt: NOW,
    }));
    const recordRunOutcome = vi.fn(async () => makeSource());

    const domain = await createDomain({
      findActiveByHostname: vi.fn(async () => makeSource()),
      safeFetch: vi.fn(async () => ({
        status: 200,
        headers: new Headers(),
        text: html,
      })),
      upsertIngested,
      recordObservationIfChanged,
      recordEvidence,
      runsCreate,
      recordRunOutcome,
    });

    const res = await domain.resolveProduct({
      input: 'https://www.startech.com.bd/sony-wh-1000xm5?utm_source=fb',
      inputType: 'URL',
      country: 'BD',
      currency: 'BDT',
    });

    expect(res.status).toBe('MATCHED');
    expect(res.productId).toBe(PRODUCT_ID);
    expect(res.listingId).toBe(LISTING_ID);
    expect(recordObservationIfChanged).toHaveBeenCalledWith(
      expect.objectContaining({ listingId: LISTING_ID }),
      expect.anything(),
    );
    expect(upsertIngested).toHaveBeenCalledTimes(1);
    expect(recordEvidence).toHaveBeenCalledTimes(1);
    expect(runsCreate).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'SUCCEEDED' }),
    );
    expect(recordRunOutcome).toHaveBeenCalledWith(SOURCE_ID, { success: true });
  });

  it('coalesces concurrent product refresh requests onto an active lease', async () => {
    const lockedUntil = '2026-12-01T00:15:00.000Z';
    const queued = makeProduct({ refresh: { state: 'QUEUED', lockedUntil } });
    const claimProductRefreshLease = vi
      .fn()
      .mockResolvedValueOnce({ acquired: true, product: queued })
      .mockResolvedValueOnce({ acquired: false, product: queued });
    const enqueueJob = vi.fn(async () => ({
      id: '65f1a2b3c4d5e6f7a8b9c099',
      type: 'REFRESH_LISTING' as const,
      payload: { productId: PRODUCT_ID },
      status: 'QUEUED' as const,
      isLive: true,
      runAt: NOW,
      attempts: 0,
      maxAttempts: 5,
      createdAt: NOW,
      updatedAt: NOW,
      expiresAt: NOW,
    }));

    const domain = await createDomain({
      claimProductRefreshLease,
      enqueueJob,
    });

    const first = await domain.refreshProduct(PRODUCT_ID);
    expect(first.jobId).toBe('65f1a2b3c4d5e6f7a8b9c099');
    expect(enqueueJob).toHaveBeenCalledTimes(1);

    const second = await domain.refreshProduct(PRODUCT_ID);
    expect(second.jobId).toBeUndefined();
    expect(second.lockedUntil).toBe(lockedUntil);
    expect(enqueueJob).toHaveBeenCalledTimes(1);
  });

  it('enforces canonical rl:product:<id> rate limit across id/slug and releases refresh state as FAILED on job error', async () => {
    const consumeRateLimit = vi.fn(async () => ({
      allowed: false,
      count: 2,
      limit: 1,
      remaining: 0,
      resetEpochSeconds: 1_800_000_000,
      retryAfterSeconds: 3600,
    }));
    const releaseProductRefreshState = vi.fn();
    const limitedDomain = await createDomain({
      consumeRateLimit,
      releaseProductRefreshState,
    });

    await expect(
      limitedDomain.refreshProduct('sony-wh-1000xm5'),
    ).rejects.toThrow(RateLimitExceededError);
    expect(consumeRateLimit).toHaveBeenCalledWith(
      expect.objectContaining({ key: `rl:product:${PRODUCT_ID}` }),
    );

    const failingDomain = await createDomain({
      findActiveByHostname: vi.fn(async () => null),
      releaseProductRefreshState,
    });
    await expect(
      failingDomain.executeQueuedJob({
        id: '65f1a2b3c4d5e6f7a8b9c099',
        type: 'REFRESH_LISTING',
        payload: {
          productId: PRODUCT_ID,
          url: 'https://unknown.example.com/item',
        },
        status: 'RUNNING',
        isLive: true,
        runAt: NOW,
        attempts: 1,
        maxAttempts: 5,
        createdAt: NOW,
        updatedAt: NOW,
        expiresAt: NOW,
      }),
    ).rejects.toThrow(DomainError);
    expect(releaseProductRefreshState).toHaveBeenCalledWith(
      PRODUCT_ID,
      'FAILED',
      expect.any(String),
    );
  });
});
