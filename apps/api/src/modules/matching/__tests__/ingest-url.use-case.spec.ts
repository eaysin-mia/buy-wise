import { Test } from '@nestjs/testing';
import type {
  BrandDto,
  ProductDto,
  ProductVariantDto,
} from '@buywise/dtos/catalog';
import type { SourceDto } from '@buywise/dtos/sources';
import { describe, expect, it, vi } from 'vitest';
import {
  type TransactionContext,
  TransactionService,
} from '#infra/database/transaction.service.js';
import { SafeFetcher } from '#infra/safe-fetcher.service.js';
import { CatalogService } from '#modules/catalog/application/catalog.service.js';
import { EvidenceService } from '#modules/evidence/application/evidence.service.js';
import { SourcesService } from '#modules/ingestion/application/sources.service.js';
import { ListingsService } from '#modules/listings/application/listings.service.js';
import { PricesService } from '#modules/prices/application/prices.service.js';
import { EntityMatchingService } from '../application/entity-matching.service.js';
import { IngestUrlUseCase } from '../application/ingest-url.use-case.js';
import {
  InvalidIngestionUrlError,
  UnsupportedSourceDomainError,
} from '../domain/matching.errors.js';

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

describe('IngestUrlUseCase', () => {
  async function createUseCase(mocks: {
    findActiveByHostname?: SourcesService['findActiveByHostname'];
    safeFetch?: SafeFetcher['fetch'];
    searchActiveProducts?: CatalogService['searchActiveProducts'];
    ensureAutoCatalogProduct?: CatalogService['ensureAutoCatalogProduct'];
    recordObservationIfChanged?: PricesService['recordObservationIfChanged'];
    upsertIngestedListing?: ListingsService['upsertIngestedListing'];
    recordSpecEvidenceBatch?: EvidenceService['recordSpecEvidenceBatch'];
    recordRun?: SourcesService['recordRun'];
    recordRunOutcome?: SourcesService['recordRunOutcome'];
  }) {
    const fakeTx = {} as TransactionContext;
    const moduleRef = await Test.createTestingModule({
      providers: [
        EntityMatchingService,
        IngestUrlUseCase,
        {
          provide: CatalogService,
          useValue: {
            listBrands: vi.fn(async () => ({
              items: [makeBrand()],
              nextCursor: null,
            })),
            findIdentifierByScopedValue: vi.fn(async () => null),
            findProductById: vi.fn(async () => makeProduct()),
            searchActiveProducts:
              mocks.searchActiveProducts ?? vi.fn(async () => [makeProduct()]),
            findVariantsByProduct: vi.fn(async () => [makeVariant()]),
            ensureAutoCatalogProduct:
              mocks.ensureAutoCatalogProduct ?? vi.fn(async () => null),
          },
        },
        {
          provide: SourcesService,
          useValue: {
            findActiveByHostname:
              mocks.findActiveByHostname ?? vi.fn(async () => null),
            recordRun: mocks.recordRun ?? vi.fn(async () => ({})),
            recordRunOutcome:
              mocks.recordRunOutcome ?? vi.fn(async () => makeSource()),
          },
        },
        {
          provide: ListingsService,
          useValue: {
            findOrCreateSellerForSource: vi.fn(async () => ({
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
            findByListingKey: vi.fn(async () => null),
            allocateListingId: vi.fn(() => LISTING_ID),
            upsertIngestedListing:
              mocks.upsertIngestedListing ??
              vi.fn(async () => ({ id: LISTING_ID })),
          },
        },
        {
          provide: PricesService,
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
          provide: EvidenceService,
          useValue: {
            recordSpecEvidenceBatch:
              mocks.recordSpecEvidenceBatch ?? vi.fn(async () => []),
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
              async <T>(
                fn: (tx: TransactionContext) => Promise<T>,
              ): Promise<T> => fn(fakeTx),
            ),
          },
        },
      ],
    }).compile();

    return {
      useCase: moduleRef.get(IngestUrlUseCase),
      fakeTx,
    };
  }

  it('rejects invalid URLs and unsupported source domains without calling SafeFetcher', async () => {
    const safeFetch = vi.fn();
    const { useCase } = await createUseCase({
      findActiveByHostname: vi.fn(async () => null),
      safeFetch,
    });

    await expect(
      useCase.ingestUrl({
        url: 'not a valid url',
        country: 'BD',
        currency: 'BDT',
      }),
    ).rejects.toThrow(InvalidIngestionUrlError);

    await expect(
      useCase.ingestUrl({
        url: 'https://unknown-shop.example.com/item',
        country: 'BD',
        currency: 'BDT',
      }),
    ).rejects.toThrow(UnsupportedSourceDomainError);

    expect(safeFetch).not.toHaveBeenCalled();
  });

  it('ingests Schema.org JSON-LD and writes seller, price, listing, and batch evidence atomically in one transaction', async () => {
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

    const upsertIngestedListing = vi.fn(async () => ({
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
    const recordSpecEvidenceBatch = vi.fn(async () => [
      {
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
      },
    ]);
    const recordRun = vi.fn(async () => ({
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

    const { useCase, fakeTx } = await createUseCase({
      findActiveByHostname: vi.fn(async () => makeSource()),
      safeFetch: vi.fn(async () => ({
        status: 200,
        headers: new Headers(),
        text: html,
      })),
      upsertIngestedListing,
      recordObservationIfChanged,
      recordSpecEvidenceBatch,
      recordRun,
      recordRunOutcome,
    });

    const res = await useCase.ingestUrl({
      url: 'https://www.startech.com.bd/sony-wh-1000xm5?utm_source=fb',
      country: 'BD',
      currency: 'BDT',
    });

    expect(res.decision?.productId).toBe(PRODUCT_ID);
    expect(res.listingId).toBe(LISTING_ID);
    expect(recordObservationIfChanged).toHaveBeenCalledWith(
      expect.objectContaining({ listingId: LISTING_ID }),
      fakeTx,
    );
    expect(upsertIngestedListing).toHaveBeenCalledWith(
      expect.objectContaining({ id: LISTING_ID }),
      fakeTx,
    );
    expect(recordSpecEvidenceBatch).toHaveBeenCalledWith(
      [
        expect.objectContaining({
          subject: 'SPECIFICATION',
          listingId: LISTING_ID,
        }),
        expect.objectContaining({
          subject: 'PRICE',
          listingId: LISTING_ID,
        }),
      ],
      fakeTx,
    );
    expect(recordRun).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'SUCCEEDED' }),
    );
    expect(recordRunOutcome).toHaveBeenCalledWith(SOURCE_ID, { success: true });
  });

  it('auto-catalogs an unseen high-confidence offer and links listing to the new product', async () => {
    const html = `
      <html><head>
        <script type="application/ld+json">
          {
            "@context": "https://schema.org",
            "@type": "Product",
            "name": "OnePlus Nord CE 5 5G",
            "brand": { "@type": "Brand", "name": "OnePlus" },
            "sku": "OP-CE5",
            "offers": {
              "@type": "Offer",
              "price": "34999",
              "priceCurrency": "BDT",
              "availability": "https://schema.org/InStock"
            }
          }
        </script>
      </head><body></body></html>
    `;

    const autoProduct = makeProduct({
      name: 'OnePlus Nord CE 5 5G',
      slug: 'oneplus-nord-ce-5-5g',
      origin: 'PIPELINE',
    });
    const ensureAutoCatalogProduct = vi.fn(async () => ({
      product: autoProduct,
      variantId: VARIANT_ID,
      created: true,
    }));
    const upsertIngestedListing = vi.fn<
      ListingsService['upsertIngestedListing']
    >(async (input) => ({
      id: LISTING_ID,
      listingKey: input.listingKey,
      sourceId: SOURCE_ID,
      sellerId: SELLER_ID,
      url: input.url,
      canonicalUrl: input.canonicalUrl,
      isAffiliate: false,
      title: input.title,
      rawAttributes: {},
      productId: input.productId,
      variantId: input.variantId,
      match: input.match,
      condition: 'NEW' as const,
      country: 'BD',
      currency: 'BDT',
      current: {
        priceMinor: 3499900,
        currency: 'BDT',
        availability: 'IN_STOCK' as const,
        observedAt: NOW,
        lastChangedAt: NOW,
        changed: true,
      },
      status: 'ACTIVE' as const,
      flags: [],
      firstSeenAt: NOW,
      lastCheckedAt: NOW,
      lastSeenAt: NOW,
      nextCheckAt: NOW,
      failCount: 0,
      createdAt: NOW,
      updatedAt: NOW,
    }));

    const { useCase } = await createUseCase({
      findActiveByHostname: vi.fn(async () => makeSource()),
      safeFetch: vi.fn(async () => ({
        status: 200,
        headers: new Headers(),
        text: html,
      })),
      searchActiveProducts: vi.fn(async () => []),
      ensureAutoCatalogProduct,
      upsertIngestedListing,
    });

    const res = await useCase.ingestUrl({
      url: 'https://www.startech.com.bd/oneplus-nord-ce-5',
      country: 'BD',
      currency: 'BDT',
    });

    expect(ensureAutoCatalogProduct).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'OnePlus Nord CE 5 5G',
        brandName: 'OnePlus',
        sourceId: SOURCE_ID,
      }),
    );
    expect(res.decision?.productId).toBe(PRODUCT_ID);
    expect(res.decision?.variantId).toBe(VARIANT_ID);
    expect(res.decision?.state).toBe('AUTO_ACCEPTED');
    expect(upsertIngestedListing).toHaveBeenCalledWith(
      expect.objectContaining({
        productId: PRODUCT_ID,
        variantId: VARIANT_ID,
      }),
      expect.anything(),
    );
  });
});
