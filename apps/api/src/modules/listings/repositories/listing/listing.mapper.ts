import type { ListingDto } from '@buywise/dtos/listings';
import type { MappableDocument } from '#infra/database/lean-document.js';
import type { ListingDocument } from './listing.schema.js';

export function mapListingToDto(
  doc: MappableDocument<ListingDocument>,
): ListingDto {
  return {
    id: doc._id.toHexString(),
    listingKey: doc.listingKey,
    sourceId: doc.sourceId.toHexString(),
    sellerId: doc.sellerId.toHexString(),
    ...(doc.externalId ? { externalId: doc.externalId } : {}),
    url: doc.url,
    canonicalUrl: doc.canonicalUrl,
    ...(doc.outboundUrl ? { outboundUrl: doc.outboundUrl } : {}),
    isAffiliate: doc.isAffiliate,
    title: doc.title,
    ...(doc.rawAttributes ? { rawAttributes: doc.rawAttributes } : {}),
    ...(doc.productId ? { productId: doc.productId.toHexString() } : {}),
    ...(doc.variantId ? { variantId: doc.variantId.toHexString() } : {}),
    match: {
      result: doc.match.result,
      state: doc.match.state,
      method: doc.match.method,
      confidence: doc.match.confidence,
      reasons: doc.match.reasons ?? [],
      ...(doc.match.candidateVariantIds
        ? {
            candidateVariantIds: doc.match.candidateVariantIds.map((id) =>
              id.toHexString(),
            ),
          }
        : {}),
      ...(doc.match.decidedBy ? { decidedBy: doc.match.decidedBy } : {}),
      ...(doc.match.decidedAt
        ? { decidedAt: doc.match.decidedAt.toISOString() }
        : {}),
    },
    condition: doc.condition,
    ...(doc.channel ? { channel: doc.channel } : {}),
    country: doc.country,
    currency: doc.currency,
    current: {
      ...(doc.current.priceMinor !== undefined
        ? { priceMinor: doc.current.priceMinor }
        : {}),
      ...(doc.current.listPriceMinor !== undefined
        ? { listPriceMinor: doc.current.listPriceMinor }
        : {}),
      ...(doc.current.shippingMinor !== undefined
        ? { shippingMinor: doc.current.shippingMinor }
        : {}),
      ...(doc.current.estimatedTotalMinor !== undefined
        ? { estimatedTotalMinor: doc.current.estimatedTotalMinor }
        : {}),
      ...(doc.current.taxIncluded !== undefined
        ? { taxIncluded: doc.current.taxIncluded }
        : {}),
      availability: doc.current.availability,
      lastChangedAt: doc.current.lastChangedAt.toISOString(),
      ...(doc.current.capturedAtKnown !== undefined
        ? { capturedAtKnown: doc.current.capturedAtKnown }
        : {}),
      ...(doc.current.statedUpdatedAt
        ? { statedUpdatedAt: doc.current.statedUpdatedAt.toISOString() }
        : {}),
    },
    ...(doc.warranty
      ? {
          warranty: {
            provider: doc.warranty.provider,
            ...(doc.warranty.months !== undefined
              ? { months: doc.warranty.months }
              : {}),
            ...(doc.warranty.notes ? { notes: doc.warranty.notes } : {}),
          },
        }
      : {}),
    ...(doc.returnPolicy
      ? {
          returnPolicy: {
            ...(doc.returnPolicy.returnable !== undefined
              ? { returnable: doc.returnPolicy.returnable }
              : {}),
            ...(doc.returnPolicy.windowDays !== undefined
              ? { windowDays: doc.returnPolicy.windowDays }
              : {}),
            ...(doc.returnPolicy.notes
              ? { notes: doc.returnPolicy.notes }
              : {}),
          },
        }
      : {}),
    flags: (doc.flags ?? []).map((f) => ({
      code: f.code,
      severity: f.severity,
      ...(f.detail ? { detail: f.detail } : {}),
      detectedAt: f.detectedAt.toISOString(),
      ...(f.evidenceId ? { evidenceId: f.evidenceId.toHexString() } : {}),
    })),
    status: doc.status,
    firstSeenAt: doc.firstSeenAt.toISOString(),
    lastCheckedAt: doc.lastCheckedAt.toISOString(),
    lastSeenAt: doc.lastSeenAt.toISOString(),
    nextCheckAt: doc.nextCheckAt.toISOString(),
    failCount: doc.failCount,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}
