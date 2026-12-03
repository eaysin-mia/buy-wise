import type {
  PriceWindowStatsDto,
  VariantPriceSummaryDto,
} from '@buywise/dtos/prices';
import type { MappableDocument } from '#infra/database/lean-document.js';
import type {
  PriceWindowStatsSubdocument,
  VariantPriceSummaryDocument,
} from './variant-price-summary.schema.js';

function mapWindowStats(win: PriceWindowStatsSubdocument): PriceWindowStatsDto {
  return {
    minMinor: win.minMinor,
    maxMinor: win.maxMinor,
    avgMinor: win.avgMinor,
    medianMinor: win.medianMinor,
    daysWithData: win.daysWithData,
  };
}

export function mapVariantPriceSummaryToDto(
  doc: MappableDocument<VariantPriceSummaryDocument>,
): VariantPriceSummaryDto {
  return {
    id: doc._id.toHexString(),
    variantId: doc.variantId.toHexString(),
    productId: doc.productId.toHexString(),
    country: doc.country,
    currency: doc.currency,
    condition: doc.condition,
    ...(doc.currentLowest
      ? {
          currentLowest: {
            priceMinor: doc.currentLowest.priceMinor,
            ...(doc.currentLowest.totalMinor !== undefined
              ? { totalMinor: doc.currentLowest.totalMinor }
              : {}),
            listingId: doc.currentLowest.listingId.toHexString(),
            sellerId: doc.currentLowest.sellerId.toHexString(),
            observedAt: doc.currentLowest.observedAt.toISOString(),
          },
        }
      : {}),
    offerCount: doc.offerCount,
    inStockOfferCount: doc.inStockOfferCount,
    allTime: {
      ...(doc.allTime?.lowestMinor !== undefined
        ? { lowestMinor: doc.allTime.lowestMinor }
        : {}),
      ...(doc.allTime?.lowestAt
        ? { lowestAt: doc.allTime.lowestAt.toISOString() }
        : {}),
      ...(doc.allTime?.highestMinor !== undefined
        ? { highestMinor: doc.allTime.highestMinor }
        : {}),
      ...(doc.allTime?.highestAt
        ? { highestAt: doc.allTime.highestAt.toISOString() }
        : {}),
    },
    windows: {
      ...(doc.windows?.d30 ? { d30: mapWindowStats(doc.windows.d30) } : {}),
      ...(doc.windows?.d90 ? { d90: mapWindowStats(doc.windows.d90) } : {}),
      ...(doc.windows?.d365 ? { d365: mapWindowStats(doc.windows.d365) } : {}),
    },
    changePct: {
      ...(doc.changePct?.d7 !== undefined ? { d7: doc.changePct.d7 } : {}),
      ...(doc.changePct?.d30 !== undefined ? { d30: doc.changePct.d30 } : {}),
      ...(doc.changePct?.d90 !== undefined ? { d90: doc.changePct.d90 } : {}),
    },
    status: doc.status,
    historyDays: doc.historyDays,
    ...(doc.firstObservedAt
      ? { firstObservedAt: doc.firstObservedAt.toISOString() }
      : {}),
    ...(doc.lastObservedAt
      ? { lastObservedAt: doc.lastObservedAt.toISOString() }
      : {}),
    computedAt: doc.computedAt.toISOString(),
  };
}
