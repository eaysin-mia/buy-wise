import type { EmbeddingDto } from '@buywise/dtos/ai';
import type { EmbeddingHydratedDocument } from './embedding.schema.js';

export function mapEmbeddingToDto(
  doc: EmbeddingHydratedDocument,
): EmbeddingDto {
  return {
    id: doc._id.toHexString(),
    ownerType: doc.ownerType,
    ownerId: doc.ownerId.toHexString(),
    model: doc.model,
    dimensions: doc.dimensions,
    textHash: doc.textHash,
    vector: doc.vector,
    createdAt: doc.createdAt.toISOString(),
  };
}
