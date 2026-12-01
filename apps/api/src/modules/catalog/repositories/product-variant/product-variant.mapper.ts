import type { ProductVariantDto } from '@buywise/dtos/catalog';
import type { MappableDocument } from '#infra/database/lean-document.js';
import type { ProductVariantDocument } from './product-variant.schema.js';
import { mapImageToDto, mapResolvedSpecToDto } from '../shared.schema.js';

export function mapProductVariantToDto(
  doc: MappableDocument<ProductVariantDocument>,
): ProductVariantDto {
  return {
    id: doc._id.toHexString(),
    productId: doc.productId.toHexString(),
    variantKey: doc.variantKey,
    label: doc.label,
    options: doc.options.map((opt) => ({
      key: opt.key,
      value: opt.value,
      displayValue: opt.displayValue,
    })),
    isDefault: doc.isDefault,
    isBundle: doc.isBundle,
    ...(doc.bundleNote ? { bundleNote: doc.bundleNote } : {}),
    specOverrides: doc.specOverrides.map(mapResolvedSpecToDto),
    images: doc.images.map(mapImageToDto),
    status: doc.status,
    ...(doc.mergedIntoId
      ? { mergedIntoId: doc.mergedIntoId.toHexString() }
      : {}),
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}
