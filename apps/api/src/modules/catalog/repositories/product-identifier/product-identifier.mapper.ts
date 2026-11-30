import type { ProductIdentifierDto } from '@buywise/dtos/catalog';
import type { ProductIdentifierHydratedDocument } from './product-identifier.schema.js';

export function mapProductIdentifierToDto(
  doc: ProductIdentifierHydratedDocument,
): ProductIdentifierDto {
  return {
    id: doc._id.toHexString(),
    type: doc.type,
    value: doc.value,
    scopeKey: doc.scopeKey,
    productId: doc.productId.toHexString(),
    ...(doc.variantId ? { variantId: doc.variantId.toHexString() } : {}),
    ...(doc.originalFormat ? { originalFormat: doc.originalFormat } : {}),
    ...(doc.sourceId ? { sourceId: doc.sourceId.toHexString() } : {}),
    ...(doc.evidenceId ? { evidenceId: doc.evidenceId.toHexString() } : {}),
    createdAt: doc.createdAt.toISOString(),
  };
}
