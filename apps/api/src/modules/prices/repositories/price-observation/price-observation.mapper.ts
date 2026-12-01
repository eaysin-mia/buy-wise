import type { PriceObservationDto } from '@buywise/dtos/prices';
import type { MappableDocument } from '#infra/database/lean-document.js';
import type { PriceObservationDocument } from './price-observation.schema.js';

export function mapPriceObservationToDto(
  doc: MappableDocument<PriceObservationDocument>,
): PriceObservationDto {
  return {
    id: doc._id.toHexString(),
    listingId: doc.listingId.toHexString(),
    observedAt: doc.observedAt.toISOString(),
    ...(doc.priceMinor !== undefined ? { priceMinor: doc.priceMinor } : {}),
    ...(doc.listPriceMinor !== undefined
      ? { listPriceMinor: doc.listPriceMinor }
      : {}),
    ...(doc.shippingMinor !== undefined
      ? { shippingMinor: doc.shippingMinor }
      : {}),
    availability: doc.availability,
    ...(doc.taxIncluded !== undefined ? { taxIncluded: doc.taxIncluded } : {}),
    currency: doc.currency,
    isOutlier: doc.isOutlier,
    ...(doc.outlierReason ? { outlierReason: doc.outlierReason } : {}),
    ...(doc.runId ? { runId: doc.runId.toHexString() } : {}),
  };
}
