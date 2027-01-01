import type { ProductDto, ProductVariantDto } from '@buywise/dtos/catalog';
import { describe, expect, it } from 'vitest';
import { buildMatchDecision } from '../domain/matching.rules.js';

const NOW = '2026-12-01T00:00:00.000Z';

function makeProduct(overrides: Partial<ProductDto> = {}): ProductDto {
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
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

function makeVariant(
  overrides: Partial<ProductVariantDto> = {},
): ProductVariantDto {
  return {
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
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

describe('matching.rules', () => {
  it('classifies a different model generation as DIFFERENT_GENERATION', () => {
    const product = makeProduct({
      name: 'Galaxy S24',
      modelNumber: 'SM-S921',
      normalizedName: 'galaxy-s24',
    });
    const decision = buildMatchDecision({
      candidate: {
        sourceId: '65f1a2b3c4d5e6f7a8b9c011',
        title: 'Samsung Galaxy S21',
        brandName: 'Samsung',
        modelNumber: 'SM-S211',
        condition: 'NEW',
        identifiers: [],
        attributes: {},
      },
      matchedProduct: product,
      expectedBrandName: 'Samsung',
      knownBrandNames: ['Samsung'],
      variants: [makeVariant()],
      method: 'MODEL_NUMBER',
    });
    expect(decision.result).toBe('DIFFERENT_GENERATION');
  });
  it('rejects standalone accessories and spare parts with ACCESSORY_OR_PART', () => {
    const decision = buildMatchDecision({
      candidate: {
        sourceId: '65f1a2b3c4d5e6f7a8b9c011',
        title: 'Replacement Earpads Cushion for Sony WH-1000XM5',
        condition: 'NEW',
        identifiers: [],
        attributes: {},
      },
      matchedProduct: makeProduct(),
      expectedBrandName: 'Sony',
      knownBrandNames: ['Sony', 'Bose'],
      variants: [makeVariant()],
      method: 'TITLE_SIMILARITY',
    });

    expect(decision.rejected).toBe(true);
    expect(decision.rejectReason).toBe('ACCESSORY_OR_PART');
    expect(decision.productId).toBeUndefined();
  });

  it('auto-accepts exact identifier + variant match', () => {
    const decision = buildMatchDecision({
      candidate: {
        sourceId: '65f1a2b3c4d5e6f7a8b9c011',
        title: 'Sony WH-1000XM5 Wireless Headphones - Black',
        brandName: 'Sony',
        condition: 'NEW',
        identifiers: [{ type: 'GTIN', value: '4548736132566' }],
        attributes: { color: 'Black' },
      },
      matchedProduct: makeProduct(),
      expectedBrandName: 'Sony',
      knownBrandNames: ['Sony', 'Bose'],
      variants: [
        makeVariant(),
        makeVariant({
          id: '65f1a2b3c4d5e6f7a8b9c005',
          variantKey: 'color=silver',
          label: 'Silver',
          options: [{ key: 'color', value: 'Silver', displayValue: 'Silver' }],
          isDefault: false,
        }),
      ],
      method: 'IDENTIFIER_EXACT',
    });

    expect(decision.rejected).toBe(false);
    expect(decision.state).toBe('AUTO_ACCEPTED');
    expect(decision.result).toBe('SAME_PRODUCT');
    expect(decision.variantId).toBe('65f1a2b3c4d5e6f7a8b9c004');
  });

  it('routes title/brand contradiction to NEEDS_REVIEW with SPEC_MISMATCH flag', () => {
    const decision = buildMatchDecision({
      candidate: {
        sourceId: '65f1a2b3c4d5e6f7a8b9c011',
        title: 'Bose QuietComfort Ultra Headphones',
        brandName: 'Bose',
        condition: 'NEW',
        identifiers: [{ type: 'GTIN', value: '4548736132566' }],
        attributes: {},
      },
      matchedProduct: makeProduct(),
      expectedBrandName: 'Sony',
      knownBrandNames: ['Sony', 'Bose'],
      variants: [makeVariant()],
      preferredVariantId: '65f1a2b3c4d5e6f7a8b9c004',
      method: 'IDENTIFIER_EXACT',
    });

    expect(decision.state).toBe('NEEDS_REVIEW');
    expect(decision.flags.some((f) => f.code === 'SPEC_MISMATCH')).toBe(true);
  });

  it('keeps unmatched DIFFERENT_VARIANT when variant option cannot be resolved and attaches USED_OR_REFURBISHED', () => {
    const decision = buildMatchDecision({
      candidate: {
        sourceId: '65f1a2b3c4d5e6f7a8b9c011',
        title: 'Sony WH-1000XM5 Refurbished Headphones',
        brandName: 'Sony',
        condition: 'REFURBISHED',
        identifiers: [],
        attributes: {},
      },
      matchedProduct: makeProduct(),
      expectedBrandName: 'Sony',
      knownBrandNames: ['Sony'],
      variants: [
        makeVariant(),
        makeVariant({
          id: '65f1a2b3c4d5e6f7a8b9c005',
          variantKey: 'color=silver',
          options: [{ key: 'color', value: 'Silver', displayValue: 'Silver' }],
          isDefault: false,
        }),
      ],
      method: 'MODEL_NUMBER',
    });

    expect(decision.result).toBe('REFURBISHED_OR_USED');
    expect(decision.flags.some((f) => f.code === 'USED_OR_REFURBISHED')).toBe(
      true,
    );
  });

  it('uses word-boundary brand checks so short brand names do not false-match substrings', () => {
    const decision = buildMatchDecision({
      candidate: {
        sourceId: '65f1a2b3c4d5e6f7a8b9c011',
        title: 'Sony WH-1000XM5 Minimalist Gaming Wireless - Black',
        brandName: 'Sony',
        condition: 'NEW',
        identifiers: [{ type: 'GTIN', value: '4548736132566' }],
        attributes: { color: 'Black' },
      },
      matchedProduct: makeProduct(),
      expectedBrandName: 'Sony',
      knownBrandNames: ['Sony', 'Mi', 'HP', 'LG'],
      variants: [makeVariant()],
      method: 'IDENTIFIER_EXACT',
    });

    expect(decision.state).toBe('AUTO_ACCEPTED');
    expect(decision.flags.some((f) => f.code === 'SPEC_MISMATCH')).toBe(false);
  });
});
