import { Test } from '@nestjs/testing';
import type {
  BrandDto,
  CategoryDto,
  ProductDto,
  ProductVariantDto,
  SpecDefinitionDto,
} from '@buywise/dtos/catalog';
import { describe, expect, it, vi } from 'vitest';
import { CatalogService } from '#modules/catalog/application/catalog.service.js';
import { EvidenceService } from '#modules/evidence/application/evidence.service.js';
import { PricesService } from '#modules/prices/application/prices.service.js';
import { CompareService } from '../application/compare.service.js';
import { CompareVariantNotFoundError } from '../domain/compare.errors.js';

describe('CompareService', () => {
  const brand: BrandDto = {
    id: '65f1a2b3c4d5e6f7a8b9c001',
    name: 'Sony',
    normalizedName: 'sony',
    slug: 'sony',
    aliases: [],
    status: 'ACTIVE',
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  };

  const category: CategoryDto = {
    id: '65f1a2b3c4d5e6f7a8b9c002',
    name: 'Headphones',
    slug: 'headphones',
    ancestorIds: [],
    depth: 0,
    path: 'headphones',
    isLeaf: true,
    variantOptionKeys: ['color'],
    defaultComparisonKeys: ['battery_life'],
    sortOrder: 0,
    status: 'ACTIVE',
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  };

  const productA: ProductDto = {
    id: '65f1a2b3c4d5e6f7a8b9c010',
    slug: 'sony-wh-1000xm5',
    name: 'Sony WH-1000XM5',
    normalizedName: 'sony wh-1000xm5',
    aliases: [],
    brandId: brand.id,
    categoryId: category.id,
    defaultVariantId: '65f1a2b3c4d5e6f7a8b9c011',
    variantCount: 1,
    status: 'ACTIVE',
    lifecycle: { stage: 'CURRENT' },
    origin: 'ADMIN',
    freshness: {},
    images: [],
    specs: [],
    refresh: { state: 'IDLE' },
    searchText: 'sony wh-1000xm5',
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  };

  const productB: ProductDto = {
    ...productA,
    id: '65f1a2b3c4d5e6f7a8b9c020',
    slug: 'bose-qc-ultra',
    name: 'Bose QC Ultra',
    normalizedName: 'bose qc ultra',
    defaultVariantId: '65f1a2b3c4d5e6f7a8b9c021',
  };

  const variantA: ProductVariantDto = {
    id: '65f1a2b3c4d5e6f7a8b9c011',
    productId: productA.id,
    variantKey: 'black',
    label: 'Black',
    options: [{ key: 'color', value: 'Black', displayValue: 'Black' }],
    isDefault: true,
    isBundle: false,
    images: [],
    specOverrides: [],
    status: 'ACTIVE',
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  };

  const variantB: ProductVariantDto = {
    ...variantA,
    id: '65f1a2b3c4d5e6f7a8b9c021',
    productId: productB.id,
    variantKey: 'silver',
    label: 'Silver',
  };

  const specDef: SpecDefinitionDto = {
    id: '65f1a2b3c4d5e6f7a8b9c030',
    categoryId: category.id,
    key: 'battery_life',
    label: 'Battery Life',
    group: 'Battery',
    valueType: 'NUMBER',
    unitDimension: 'NONE',
    canonicalUnit: 'h',
    allowedUnits: ['h'],
    direction: 'HIGHER_BETTER',
    isFilterable: true,
    isComparable: true,
    displayOrder: 1,
    status: 'ACTIVE',
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  };

  it('resolves merged variants transparently and builds comparison rows with differences', async () => {
    const mergedVariant: ProductVariantDto = {
      ...variantA,
      id: '65f1a2b3c4d5e6f7a8b9c099',
      status: 'MERGED',
      mergedIntoId: variantA.id,
    };

    const moduleRef = await Test.createTestingModule({
      providers: [
        CompareService,
        {
          provide: CatalogService,
          useValue: {
            findVariantById: vi.fn(async (id: string) => {
              if (id === mergedVariant.id) return mergedVariant;
              if (id === variantA.id) return variantA;
              if (id === variantB.id) return variantB;
              return null;
            }),
            getProductEntity: vi.fn(async (id: string) =>
              id === productA.id ? productA : productB,
            ),
            findBrandById: vi.fn(async () => brand),
            findCategoryById: vi.fn(async () => category),
            listSpecDefinitions: vi.fn(async () => [specDef]),
          },
        },
        {
          provide: EvidenceService,
          useValue: {
            getProductSpecs: vi.fn(async (productId: string) => ({
              productId,
              specs: [
                {
                  key: 'battery_life',
                  valueType: 'NUMBER' as const,
                  valueNumber: productId === productA.id ? 30 : 24,
                  unit: 'h',
                  display: productId === productA.id ? '30 h' : '24 h',
                  status: 'VERIFIED' as const,
                  claimed: {
                    valueNumber: productId === productA.id ? 30 : 24,
                    unit: 'h',
                  },
                  evidenceIds: [],
                  resolvedAt: '2026-12-01T00:00:00.000Z',
                },
              ],
            })),
          },
        },
        {
          provide: PricesService,
          useValue: {
            findVariantPriceSummary: vi.fn(async () => null),
          },
        },
      ],
    }).compile();

    const service = moduleRef.get(CompareService);
    const result = await service.compareVariants({
      variantIds: [mergedVariant.id, variantB.id],
      country: 'BD',
      currency: 'BDT',
    });

    expect(result.items).toHaveLength(2);
    expect(result.items[0]?.variant.id).toBe(variantA.id);
    expect(result.specRows).toHaveLength(1);
    expect(result.specRows[0]?.hasDifference).toBe(true);
    expect(result.specRows[0]?.cells).toHaveLength(2);
  });

  it('throws CompareVariantNotFoundError when a variant does not exist', async () => {
    const moduleRef = await Test.createTestingModule({
      providers: [
        CompareService,
        {
          provide: CatalogService,
          useValue: { findVariantById: vi.fn(async () => null) },
        },
        { provide: EvidenceService, useValue: {} },
        { provide: PricesService, useValue: {} },
      ],
    }).compile();

    const service = moduleRef.get(CompareService);
    await expect(
      service.compareVariants({
        variantIds: ['65f1a2b3c4d5e6f7a8b9c099'],
        country: 'BD',
        currency: 'BDT',
      }),
    ).rejects.toThrow(CompareVariantNotFoundError);
  });
});
