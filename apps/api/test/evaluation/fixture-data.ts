import type { ProductDto, ProductVariantDto } from '@buywise/dtos/catalog';

export function makeEvaluationProduct(): ProductDto {
  const now = '2026-01-01T00:00:00.000Z';
  return {
    id: '65f1a2b3c4d5e6f7a8b9c001',
    brandId: '65f1a2b3c4d5e6f7a8b9c002',
    categoryId: '65f1a2b3c4d5e6f7a8b9c003',
    name: 'WH-1000XM5',
    normalizedName: 'wh-1000xm5',
    slug: 'sony-wh-1000xm5',
    aliases: [],
    searchText: 'Sony WH-1000XM5',
    modelNumber: 'WH-1000XM5',
    lifecycle: { stage: 'CURRENT' },
    images: [],
    specs: [],
    defaultVariantId: '65f1a2b3c4d5e6f7a8b9c004',
    variantCount: 2,
    freshness: {},
    refresh: { state: 'IDLE' },
    origin: 'ADMIN',
    status: 'ACTIVE',
    createdAt: now,
    updatedAt: now,
  };
}

export function makeEvaluationVariants(): ProductVariantDto[] {
  const now = '2026-01-01T00:00:00.000Z';
  return [
    {
      id: '65f1a2b3c4d5e6f7a8b9c004',
      productId: '65f1a2b3c4d5e6f7a8b9c001',
      variantKey: 'color=black',
      label: 'Black',
      options: [{ key: 'color', value: 'Black', displayValue: 'Black' }],
      isDefault: true,
      isBundle: false,
      specOverrides: [],
      images: [],
      status: 'ACTIVE',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: '65f1a2b3c4d5e6f7a8b9c005',
      productId: '65f1a2b3c4d5e6f7a8b9c001',
      variantKey: 'color=silver',
      label: 'Silver',
      options: [{ key: 'color', value: 'Silver', displayValue: 'Silver' }],
      isDefault: false,
      isBundle: false,
      specOverrides: [],
      images: [],
      status: 'ACTIVE',
      createdAt: now,
      updatedAt: now,
    },
  ];
}
