import { Test } from '@nestjs/testing';
import type { ProductDto } from '@buywise/dtos/catalog';
import { describe, expect, it, vi } from 'vitest';
import { RateLimitExceededError } from '#infra/infra.errors.js';
import { RateLimitService } from '#infra/rate-limit/rate-limit.service.js';
import { CatalogService } from '#modules/catalog/application/catalog.service.js';
import { JobQueueService } from '#modules/ingestion/application/job-queue.service.js';
import { SourcesService } from '#modules/ingestion/application/sources.service.js';
import { SEARCH_PORT } from '#modules/ingestion/search/search.port.js';
import { IngestUrlUseCase } from '../application/ingest-url.use-case.js';
import { RefreshProductUseCase } from '../application/refresh-product.use-case.js';
import { ResolveProductUseCase } from '../application/resolve-product.use-case.js';
import { UnsupportedSourceDomainError } from '../domain/matching.errors.js';

const NOW = '2026-12-01T00:00:00.000Z';
const PRODUCT_ID = '65f1a2b3c4d5e6f7a8b9c013';
const VARIANT_ID = '65f1a2b3c4d5e6f7a8b9c014';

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

describe('ResolveProductUseCase & RefreshProductUseCase', () => {
  async function createUseCases(mocks: {
    ingestUrl?: IngestUrlUseCase['ingestUrl'];
    searchActiveProducts?: CatalogService['searchActiveProducts'];
    claimProductRefreshLease?: CatalogService['claimProductRefreshLease'];
    releaseProductRefreshState?: CatalogService['releaseProductRefreshState'];
    enqueueJob?: JobQueueService['enqueue'];
    consumeRateLimit?: RateLimitService['consume'];
  }) {
    const moduleRef = await Test.createTestingModule({
      providers: [
        ResolveProductUseCase,
        RefreshProductUseCase,
        {
          provide: IngestUrlUseCase,
          useValue: {
            ingestUrl: mocks.ingestUrl ?? vi.fn(),
          },
        },
        {
          provide: CatalogService,
          useValue: {
            findProductByIdOrSlug: vi.fn(async () => makeProduct()),
            searchActiveProducts:
              mocks.searchActiveProducts ?? vi.fn(async () => [makeProduct()]),
            claimProductRefreshLease: mocks.claimProductRefreshLease ?? vi.fn(),
            releaseProductRefreshState:
              mocks.releaseProductRefreshState ?? vi.fn(),
          },
        },
        {
          provide: JobQueueService,
          useValue: {
            enqueue: mocks.enqueueJob ?? vi.fn(),
          },
        },
        {
          provide: SourcesService,
          useValue: {
            findSourceById: vi.fn(async () => null),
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

    return {
      resolveUseCase: moduleRef.get(ResolveProductUseCase),
      refreshUseCase: moduleRef.get(RefreshProductUseCase),
    };
  }

  it('resolves unique NAME matches and delegates URL inputs', async () => {
    const ingestUrl = vi.fn(async () => {
      throw new UnsupportedSourceDomainError('unknown-shop.example.com');
    });
    const { resolveUseCase } = await createUseCases({ ingestUrl });

    const byName = await resolveUseCase.resolveProduct({
      input: 'Sony WH-1000XM5',
      inputType: 'PRODUCT_NAME',
      country: 'BD',
      currency: 'BDT',
    });
    expect(byName).toEqual({
      status: 'MATCHED',
      productId: PRODUCT_ID,
      variantId: VARIANT_ID,
      candidates: [PRODUCT_ID],
    });

    await expect(
      resolveUseCase.resolveProduct({
        input: 'https://unknown-shop.example.com/item',
        inputType: 'URL',
        country: 'BD',
        currency: 'BDT',
      }),
    ).rejects.toThrow(UnsupportedSourceDomainError);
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

    const { refreshUseCase } = await createUseCases({
      claimProductRefreshLease,
      enqueueJob,
    });

    const first = await refreshUseCase.refreshProduct(PRODUCT_ID);
    expect(first.jobId).toBe('65f1a2b3c4d5e6f7a8b9c099');
    expect(enqueueJob).toHaveBeenCalledTimes(1);

    const second = await refreshUseCase.refreshProduct(PRODUCT_ID);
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
    const { refreshUseCase: limited } = await createUseCases({
      consumeRateLimit,
      releaseProductRefreshState,
    });

    await expect(limited.refreshProduct('sony-wh-1000xm5')).rejects.toThrow(
      RateLimitExceededError,
    );
    expect(consumeRateLimit).toHaveBeenCalledWith(
      expect.objectContaining({ key: `rl:product:${PRODUCT_ID}` }),
    );

    const { refreshUseCase: failing } = await createUseCases({
      ingestUrl: vi.fn(async () => {
        throw new UnsupportedSourceDomainError('unknown.example.com');
      }),
      releaseProductRefreshState,
    });

    await expect(
      failing.executeQueuedJob({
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
    ).rejects.toThrow(UnsupportedSourceDomainError);

    expect(releaseProductRefreshState).toHaveBeenCalledWith(
      PRODUCT_ID,
      'FAILED',
      expect.any(String),
    );
  });
});
