import type { PriceDailyDto } from '@buywise/dtos/prices';
import type { MappableDocument } from '#infra/database/lean-document.js';
import type { PriceDailyDocument } from './price-daily.schema.js';

export function mapPriceDailyToDto(
  doc: MappableDocument<PriceDailyDocument>,
): PriceDailyDto {
  return {
    id: doc._id.toHexString(),
    variantId: doc.variantId.toHexString(),
    country: doc.country,
    currency: doc.currency,
    condition: doc.condition,
    date: doc.date.toISOString(),
    minPriceMinor: doc.minPriceMinor,
    maxPriceMinor: doc.maxPriceMinor,
    medianPriceMinor: doc.medianPriceMinor,
    avgPriceMinor: doc.avgPriceMinor,
    ...(doc.minTotalMinor !== undefined
      ? { minTotalMinor: doc.minTotalMinor }
      : {}),
    offerCount: doc.offerCount,
    inStockOfferCount: doc.inStockOfferCount,
    lowestListingId: doc.lowestListingId.toHexString(),
    lowestSellerId: doc.lowestSellerId.toHexString(),
    observationCount: doc.observationCount,
    computedAt: doc.computedAt.toISOString(),
  };
}
