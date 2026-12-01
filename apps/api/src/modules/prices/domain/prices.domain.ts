import { Injectable } from '@nestjs/common';
import type { Availability, Condition } from '@buywise/dtos';
import type {
  PriceHistoryQueryDto,
  PriceHistoryResponseDto,
  PriceSummaryQueryDto,
  VariantPriceSummaryDto,
} from '@buywise/dtos/prices';
import type { ClientSession } from 'mongoose';
import { CatalogEntityNotFoundError } from '#modules/catalog/catalog.errors.js';
import { ProductRepository } from '#modules/catalog/repositories/product/product.repository.js';
import { PriceDailyRepository } from '../repositories/price-daily/price-daily.repository.js';
import { PriceObservationRepository } from '../repositories/price-observation/price-observation.repository.js';
import { VariantPriceSummaryRepository } from '../repositories/variant-price-summary/variant-price-summary.repository.js';
import {
  type AnomalyCheckResult,
  classifyPriceStatus,
  computeMedian,
  computeWindowStats,
  evaluatePriceAnomaly,
} from './price-analytics.js';

export interface ListingSnapshotForPrice {
  listingId: string;
  sellerId: string;
  productId: string;
  variantId: string;
  country: string;
  currency: string;
  condition: Condition;
  priceMinor?: number;
  listPriceMinor?: number;
  shippingMinor?: number;
  estimatedTotalMinor?: number;
  availability: Availability;
  taxIncluded?: boolean;
  observedAt: string;
}

interface PricedOffer extends ListingSnapshotForPrice {
  priceMinor: number;
}

function toUtcDayStartIso(isoOrNow?: string): string {
  const d = isoOrNow ? new Date(isoOrNow) : new Date();
  return new Date(
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()),
  ).toISOString();
}

@Injectable()
export class PricesDomain {
  constructor(
    private readonly observations: PriceObservationRepository,
    private readonly daily: PriceDailyRepository,
    private readonly summaries: VariantPriceSummaryRepository,
    private readonly products: ProductRepository,
  ) {}

  async recordObservationIfChanged(
    input: {
      listingId: string;
      previous: {
        priceMinor?: number;
        listPriceMinor?: number;
        shippingMinor?: number;
        availability: Availability;
      } | null;
      next: {
        priceMinor?: number;
        listPriceMinor?: number;
        shippingMinor?: number;
        availability: Availability;
        taxIncluded?: boolean;
        currency: string;
      };
      baselineMinor?: number;
      observedAt?: string;
      runId?: string;
    },
    session?: ClientSession,
  ): Promise<{ recorded: boolean; check: AnomalyCheckResult }> {
    const changed =
      !input.previous ||
      input.previous.priceMinor !== input.next.priceMinor ||
      input.previous.listPriceMinor !== input.next.listPriceMinor ||
      input.previous.shippingMinor !== input.next.shippingMinor ||
      input.previous.availability !== input.next.availability;

    const latest = await this.observations.findLatestForListing(
      input.listingId,
      session,
    );
    const check = evaluatePriceAnomaly({
      priceMinor: input.next.priceMinor,
      baselineMinor: input.baselineMinor ?? input.previous?.priceMinor,
      latestObservation: latest,
    });

    if (!changed && !check.isOutlier) {
      return { recorded: false, check };
    }

    await this.observations.create(
      {
        listingId: input.listingId,
        observedAt: input.observedAt ?? new Date().toISOString(),
        priceMinor: input.next.priceMinor,
        listPriceMinor: input.next.listPriceMinor,
        shippingMinor: input.next.shippingMinor,
        availability: input.next.availability,
        taxIncluded: input.next.taxIncluded,
        currency: input.next.currency,
        isOutlier: check.isOutlier,
        outlierReason: check.outlierReason,
        runId: input.runId,
      },
      session,
    );

    return { recorded: true, check };
  }

  async rollupVariantDay(input: {
    variantId: string;
    productId: string;
    country: string;
    currency: string;
    condition: Condition;
    dateIso: string;
    offers: ListingSnapshotForPrice[];
  }): Promise<VariantPriceSummaryDto | null> {
    const eligible: PricedOffer[] = [];
    for (const offer of input.offers) {
      if (
        offer.priceMinor !== undefined &&
        offer.priceMinor > 0 &&
        (offer.availability === 'IN_STOCK' ||
          offer.availability === 'LOW_STOCK')
      ) {
        eligible.push({ ...offer, priceMinor: offer.priceMinor });
      }
    }

    if (eligible.length === 0) {
      return this.recomputeSummary({
        variantId: input.variantId,
        productId: input.productId,
        country: input.country,
        currency: input.currency,
        condition: input.condition,
        offerCount: 0,
        inStockOfferCount: 0,
      });
    }

    const sortedByPrice = [...eligible].sort(
      (a, b) => a.priceMinor - b.priceMinor,
    );
    const lowest = sortedByPrice[0];
    if (!lowest) {
      return null;
    }

    const prices = sortedByPrice.map((o) => o.priceMinor);
    const totals = sortedByPrice
      .map((o) => o.estimatedTotalMinor)
      .filter((t): t is number => t !== undefined);
    const nowIso = new Date().toISOString();
    const inStockCount = eligible.filter(
      (o) => o.availability === 'IN_STOCK',
    ).length;

    await this.daily.upsertDaily({
      variantId: input.variantId,
      country: input.country,
      currency: input.currency,
      condition: input.condition,
      date: toUtcDayStartIso(input.dateIso),
      minPriceMinor: Math.min(...prices),
      maxPriceMinor: Math.max(...prices),
      medianPriceMinor: computeMedian(prices),
      avgPriceMinor: Math.round(
        prices.reduce((acc, p) => acc + p, 0) / prices.length,
      ),
      ...(totals.length > 0 ? { minTotalMinor: Math.min(...totals) } : {}),
      offerCount: eligible.length,
      inStockOfferCount: inStockCount,
      lowestListingId: lowest.listingId,
      lowestSellerId: lowest.sellerId,
      observationCount: eligible.length,
      computedAt: nowIso,
    });

    return this.recomputeSummary({
      variantId: input.variantId,
      productId: input.productId,
      country: input.country,
      currency: input.currency,
      condition: input.condition,
      currentLowest: {
        priceMinor: lowest.priceMinor,
        ...(lowest.estimatedTotalMinor !== undefined
          ? { totalMinor: lowest.estimatedTotalMinor }
          : {}),
        listingId: lowest.listingId,
        sellerId: lowest.sellerId,
        observedAt: lowest.observedAt,
      },
      offerCount: eligible.length,
      inStockOfferCount: inStockCount,
    });
  }

  async recomputeSummary(input: {
    variantId: string;
    productId: string;
    country: string;
    currency: string;
    condition: Condition;
    currentLowest?: {
      priceMinor: number;
      totalMinor?: number;
      listingId: string;
      sellerId: string;
      observedAt: string;
    };
    offerCount: number;
    inStockOfferCount: number;
  }): Promise<VariantPriceSummaryDto> {
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const series = await this.daily.findSeries({
      variantId: input.variantId,
      country: input.country,
      currency: input.currency,
      condition: input.condition,
    });

    const cutoff = (days: number) =>
      new Date(nowMs - days * 24 * 60 * 60 * 1000).toISOString();

    const d30 = computeWindowStats(series.filter((p) => p.date >= cutoff(30)));
    const d90 = computeWindowStats(series.filter((p) => p.date >= cutoff(90)));
    const d365 = computeWindowStats(
      series.filter((p) => p.date >= cutoff(365)),
    );

    let lowestPoint = series[0];
    let highestPoint = series[0];
    for (const point of series) {
      if (lowestPoint && point.minPriceMinor < lowestPoint.minPriceMinor) {
        lowestPoint = point;
      }
      if (highestPoint && point.maxPriceMinor > highestPoint.maxPriceMinor) {
        highestPoint = point;
      }
    }

    const pctChange = (days: number): number | undefined => {
      if (!input.currentLowest) return undefined;
      const windowStart = cutoff(days);
      const earliest = series[0];
      if (!earliest || earliest.date > windowStart) return undefined;
      const past = series.find((p) => p.date >= windowStart);
      if (!past || past.minPriceMinor <= 0) return undefined;
      return Number(
        (
          ((input.currentLowest.priceMinor - past.minPriceMinor) /
            past.minPriceMinor) *
          100
        ).toFixed(2),
      );
    };

    const status = classifyPriceStatus({
      historyDays: series.length,
      offerCount: input.offerCount,
      currentLowestMinor: input.currentLowest?.priceMinor,
      allTimeLowestMinor: lowestPoint?.minPriceMinor,
      d90,
      d30,
    });

    const firstPoint = series[0];
    const lastPoint = series.at(-1);

    return this.summaries.upsertSummary({
      variantId: input.variantId,
      productId: input.productId,
      country: input.country,
      currency: input.currency,
      condition: input.condition,
      currentLowest: input.currentLowest,
      offerCount: input.offerCount,
      inStockOfferCount: input.inStockOfferCount,
      allTime: {
        ...(lowestPoint
          ? {
              lowestMinor: lowestPoint.minPriceMinor,
              lowestAt: lowestPoint.date,
            }
          : {}),
        ...(highestPoint
          ? {
              highestMinor: highestPoint.maxPriceMinor,
              highestAt: highestPoint.date,
            }
          : {}),
      },
      windows: { d30, d90, d365 },
      changePct: {
        d7: pctChange(7),
        d30: pctChange(30),
        d90: pctChange(90),
      },
      status,
      historyDays: series.length,
      ...(firstPoint ? { firstObservedAt: firstPoint.date } : {}),
      ...(lastPoint ? { lastObservedAt: lastPoint.date } : {}),
      computedAt: nowIso,
    });
  }

  async getPriceSummary(
    productIdOrSlug: string,
    query: PriceSummaryQueryDto,
  ): Promise<VariantPriceSummaryDto | null> {
    const product = await this.products.findByIdOrSlug(productIdOrSlug);
    if (!product) {
      throw new CatalogEntityNotFoundError('Product', productIdOrSlug);
    }
    const variantId = query.variantId ?? product.defaultVariantId;
    return this.summaries.findOne({
      variantId,
      country: query.country,
      currency: query.currency,
      condition: query.condition,
    });
  }

  async getPriceHistory(
    productIdOrSlug: string,
    query: PriceHistoryQueryDto,
  ): Promise<PriceHistoryResponseDto> {
    const product = await this.products.findByIdOrSlug(productIdOrSlug);
    if (!product) {
      throw new CatalogEntityNotFoundError('Product', productIdOrSlug);
    }
    const variantId = query.variantId ?? product.defaultVariantId;

    const daysMap: Record<PriceHistoryQueryDto['range'], number | undefined> = {
      '30d': 30,
      '90d': 90,
      '365d': 365,
      all: undefined,
    };
    const days = daysMap[query.range];
    const fromDate = days
      ? new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString()
      : undefined;

    const points = await this.daily.findSeries({
      variantId,
      country: query.country,
      currency: query.currency,
      condition: query.condition,
      fromDate,
    });

    return {
      variantId,
      country: query.country,
      currency: query.currency,
      condition: query.condition,
      range: query.range,
      points,
    };
  }
}
