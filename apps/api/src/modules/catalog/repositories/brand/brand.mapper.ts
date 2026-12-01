import type { BrandDto } from '@buywise/dtos/catalog';
import type { MappableDocument } from '#infra/database/lean-document.js';
import type { BrandDocument } from './brand.schema.js';
import { mapImageToDto } from '../shared.schema.js';

export function mapBrandToDto(doc: MappableDocument<BrandDocument>): BrandDto {
  return {
    id: doc._id.toHexString(),
    name: doc.name,
    normalizedName: doc.normalizedName,
    slug: doc.slug,
    aliases: doc.aliases,
    ...(doc.websiteUrl ? { websiteUrl: doc.websiteUrl } : {}),
    ...(doc.logo ? { logo: mapImageToDto(doc.logo) } : {}),
    status: doc.status,
    ...(doc.mergedIntoId
      ? { mergedIntoId: doc.mergedIntoId.toHexString() }
      : {}),
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}
