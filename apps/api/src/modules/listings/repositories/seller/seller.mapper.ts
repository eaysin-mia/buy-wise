import type { SellerDto } from '@buywise/dtos/listings';
import type { MappableDocument } from '#infra/database/lean-document.js';
import type { SellerDocument } from './seller.schema.js';

export function mapSellerToDto(
  doc: MappableDocument<SellerDocument>,
): SellerDto {
  return {
    id: doc._id.toHexString(),
    name: doc.name,
    normalizedName: doc.normalizedName,
    slug: doc.slug,
    type: doc.type,
    sourceId: doc.sourceId.toHexString(),
    ...(doc.externalId ? { externalId: doc.externalId } : {}),
    ...(doc.domain ? { domain: doc.domain } : {}),
    ...(doc.url ? { url: doc.url } : {}),
    countries: doc.countries ?? [],
    authorizedForBrandIds: (doc.authorizedForBrandIds ?? []).map((id) =>
      id.toHexString(),
    ),
    trust: {
      ...(doc.trust?.rating !== undefined ? { rating: doc.trust.rating } : {}),
      ...(doc.trust?.ratingCount !== undefined
        ? { ratingCount: doc.trust.ratingCount }
        : {}),
      ...(doc.trust?.isPlatformVerified !== undefined
        ? { isPlatformVerified: doc.trust.isPlatformVerified }
        : {}),
      ...(doc.trust?.observedAt
        ? { observedAt: doc.trust.observedAt.toISOString() }
        : {}),
    },
    status: doc.status,
    ...(doc.mergedIntoId
      ? { mergedIntoId: doc.mergedIntoId.toHexString() }
      : {}),
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}
