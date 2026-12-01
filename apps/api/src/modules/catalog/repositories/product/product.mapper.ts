import type { ProductDto } from '@buywise/dtos/catalog';
import type { MappableDocument } from '#infra/database/lean-document.js';
import type { ProductDocument } from './product.schema.js';
import { mapImageToDto, mapResolvedSpecToDto } from '../shared.schema.js';

export function mapProductToDto(
  doc: MappableDocument<ProductDocument>,
): ProductDto {
  return {
    id: doc._id.toHexString(),
    brandId: doc.brandId.toHexString(),
    categoryId: doc.categoryId.toHexString(),
    name: doc.name,
    normalizedName: doc.normalizedName,
    slug: doc.slug,
    aliases: doc.aliases,
    searchText: doc.searchText,
    ...(doc.modelNumber ? { modelNumber: doc.modelNumber } : {}),
    ...(doc.seriesName ? { seriesName: doc.seriesName } : {}),
    ...(doc.generation
      ? {
          generation: {
            ...(doc.generation.label ? { label: doc.generation.label } : {}),
            ...(doc.generation.number !== undefined
              ? { number: doc.generation.number }
              : {}),
          },
        }
      : {}),
    ...(doc.description ? { description: doc.description } : {}),
    lifecycle: {
      stage: doc.lifecycle.stage,
      ...(doc.lifecycle.releasedAt
        ? { releasedAt: doc.lifecycle.releasedAt.toISOString() }
        : {}),
      ...(doc.lifecycle.releasedAtPrecision
        ? { releasedAtPrecision: doc.lifecycle.releasedAtPrecision }
        : {}),
      ...(doc.lifecycle.discontinuedAt
        ? { discontinuedAt: doc.lifecycle.discontinuedAt.toISOString() }
        : {}),
    },
    ...(doc.officialUrl ? { officialUrl: doc.officialUrl } : {}),
    images: doc.images.map(mapImageToDto),
    specs: doc.specs.map(mapResolvedSpecToDto),
    defaultVariantId: doc.defaultVariantId.toHexString(),
    variantCount: doc.variantCount,
    freshness: {
      ...(doc.freshness.specsAt
        ? { specsAt: doc.freshness.specsAt.toISOString() }
        : {}),
      ...(doc.freshness.listingsAt
        ? { listingsAt: doc.freshness.listingsAt.toISOString() }
        : {}),
      ...(doc.freshness.reviewsAt
        ? { reviewsAt: doc.freshness.reviewsAt.toISOString() }
        : {}),
      ...(doc.freshness.communityAt
        ? { communityAt: doc.freshness.communityAt.toISOString() }
        : {}),
      ...(doc.freshness.alternativesAt
        ? { alternativesAt: doc.freshness.alternativesAt.toISOString() }
        : {}),
      ...(doc.freshness.insightAt
        ? { insightAt: doc.freshness.insightAt.toISOString() }
        : {}),
    },
    refresh: {
      state: doc.refresh.state,
      ...(doc.refresh.lockedUntil
        ? { lockedUntil: doc.refresh.lockedUntil.toISOString() }
        : {}),
      ...(doc.refresh.lastRequestedAt
        ? { lastRequestedAt: doc.refresh.lastRequestedAt.toISOString() }
        : {}),
      ...(doc.refresh.lastCompletedAt
        ? { lastCompletedAt: doc.refresh.lastCompletedAt.toISOString() }
        : {}),
      ...(doc.refresh.lastError ? { lastError: doc.refresh.lastError } : {}),
    },
    origin: doc.origin,
    status: doc.status,
    ...(doc.mergedIntoId
      ? { mergedIntoId: doc.mergedIntoId.toHexString() }
      : {}),
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}
