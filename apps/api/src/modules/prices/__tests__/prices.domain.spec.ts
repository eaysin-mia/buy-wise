import { Test } from '@nestjs/testing';
import { describe, expect, it, vi } from 'vitest';
import { ProductRepository } from '#modules/catalog/repositories/product/product.repository.js';
import {
  classifyPriceStatus,
  evaluatePriceAnomaly,
} from '../domain/price-analytics.js';
import { PricesDomain } from '../domain/prices.domain.js';
import { PriceDailyRepository } from '../repositories/price-daily/price-daily.repository.js';
import { PriceObservationRepository } from '../repositories/price-observation/price-observation.repository.js';
import { VariantPriceSummaryRepository } from '../repositories/variant-price-summary/variant-price-summary.repository.js';

describe('price-analytics', () => {
  it('quarantines PRICE_PARSE_ANOMALY and accepts on 2-check confirmation within 2%', () => {
    const first = evaluatePriceAnomaly({
      priceMinor: 650,
      baselineMinor: 65000,
    });
    expect(first.isOutlier).toBe(true);
    expect(first.outlierReason).toBe('PRICE_PARSE_ANOMALY');
    expect(first.shouldUpdateListingCurrent).toBe(false);

    const second = evaluatePriceAnomaly({
      priceMinor: 655,
      baselineMinor: 65000,
      latestObservation: {
        id: 'obs-1',
        listingId: 'list-1',
        observedAt: '2026-01-01T00:00:00.000Z',
        priceMinor: 650,
        availability: 'IN_STOCK',
        currency: 'BDT',
        isOutlier: true,
        outlierReason: 'PRICE_PARSE_ANOMALY',
      },
    });
    expect(second.isOutlier).toBe(false);
    expect(second.shouldUpdateListingCurrent).toBe(true);
    expect(second.clearFlagCodes).toContain('PRICE_PARSE_ANOMALY');
  });

  it('flags UNUSUALLY_LOW_PRICE without marking isOutlier', () => {
    const res = evaluatePriceAnomaly({
      priceMinor: 5000,
      baselineMinor: 10000,
    });
    expect(res.isOutlier).toBe(false);
    expect(res.shouldUpdateListingCurrent).toBe(true);
    expect(res.addFlag?.code).toBe('UNUSUALLY_LOW_PRICE');
  });

  it('gates PriceStatus to INSUFFICIENT_DATA when <14 days or <2 offers', () => {
    expect(
      classifyPriceStatus({
        historyDays: 10,
        offerCount: 5,
        currentLowestMinor: 1000,
        allTimeLowestMinor: 1000,
        d90: {
          minMinor: 1000,
          maxMinor: 2000,
          avgMinor: 1500,
          medianMinor: 1500,
          daysWithData: 10,
        },
      }),
    ).toBe('INSUFFICIENT_DATA');

    expect(
      classifyPriceStatus({
        historyDays: 20,
        offerCount: 2,
        currentLowestMinor: 1000,
        allTimeLowestMinor: 1000,
        d90: {
          minMinor: 1000,
          maxMinor: 2000,
          avgMinor: 1500,
          medianMinor: 1500,
          daysWithData: 20,
        },
      }),
    ).toBe('AT_HISTORICAL_LOW');
  });
});

describe('PricesDomain', () => {
  it('writes priceObservation only when price or availability changes', async () => {
    const create = vi.fn(async () => ({
      id: 'obs-1',
      listingId: '507f1f77bcf86cd799439011',
      observedAt: '2026-01-01T00:00:00.000Z',
      priceMinor: 9500,
      availability: 'IN_STOCK' as const,
      currency: 'BDT',
      isOutlier: false,
    }));

    const moduleRef = await Test.createTestingModule({
      providers: [
        PricesDomain,
        {
          provide: PriceObservationRepository,
          useValue: {
            findLatestForListing: vi.fn(async () => null),
            create,
          },
        },
        { provide: PriceDailyRepository, useValue: {} },
        { provide: VariantPriceSummaryRepository, useValue: {} },
        { provide: ProductRepository, useValue: {} },
      ],
    }).compile();

    const domain = moduleRef.get(PricesDomain);

    const unchanged = await domain.recordObservationIfChanged({
      listingId: '507f1f77bcf86cd799439011',
      previous: { priceMinor: 10000, availability: 'IN_STOCK' },
      next: { priceMinor: 10000, availability: 'IN_STOCK', currency: 'BDT' },
    });
    expect(unchanged.recorded).toBe(false);
    expect(create).not.toHaveBeenCalled();

    const changed = await domain.recordObservationIfChanged({
      listingId: '507f1f77bcf86cd799439011',
      previous: { priceMinor: 10000, availability: 'IN_STOCK' },
      next: { priceMinor: 9500, availability: 'IN_STOCK', currency: 'BDT' },
    });
    expect(changed.recorded).toBe(true);
    expect(create).toHaveBeenCalledTimes(1);
  });

  it('omits pctChange windows when history does not span the full window', async () => {
    const yesterdayIso = new Date(
      Date.now() - 24 * 60 * 60 * 1000,
    ).toISOString();
    const moduleRef = await Test.createTestingModule({
      providers: [
        PricesDomain,
        { provide: PriceObservationRepository, useValue: {} },
        {
          provide: PriceDailyRepository,
          useValue: {
            findSeries: vi.fn(async () => [
              {
                id: 'd-1',
                variantId: '507f1f77bcf86cd799439011',
                country: 'BD',
                currency: 'BDT',
                condition: 'NEW' as const,
                date: yesterdayIso,
                minPriceMinor: 10000,
                maxPriceMinor: 10000,
                medianPriceMinor: 10000,
                avgPriceMinor: 10000,
                offerCount: 2,
                inStockOfferCount: 2,
                lowestListingId: '507f1f77bcf86cd799439012',
                lowestSellerId: '507f1f77bcf86cd799439013',
                observationCount: 2,
                computedAt: yesterdayIso,
              },
            ]),
          },
        },
        {
          provide: VariantPriceSummaryRepository,
          useValue: {
            upsertSummary: vi.fn(async (input) => ({
              id: 'sum-1',
              ...input,
            })),
          },
        },
        { provide: ProductRepository, useValue: {} },
      ],
    }).compile();

    const domain = moduleRef.get(PricesDomain);
    const summary = await domain.recomputeSummary({
      variantId: '507f1f77bcf86cd799439011',
      productId: '507f1f77bcf86cd799439014',
      country: 'BD',
      currency: 'BDT',
      condition: 'NEW',
      currentLowest: {
        priceMinor: 10000,
        listingId: '507f1f77bcf86cd799439012',
        sellerId: '507f1f77bcf86cd799439013',
        observedAt: yesterdayIso,
      },
      offerCount: 2,
      inStockOfferCount: 2,
    });

    expect(summary.changePct.d7).toBeUndefined();
    expect(summary.changePct.d30).toBeUndefined();
    expect(summary.changePct.d90).toBeUndefined();
    expect(summary.status).toBe('INSUFFICIENT_DATA');
  });
});
