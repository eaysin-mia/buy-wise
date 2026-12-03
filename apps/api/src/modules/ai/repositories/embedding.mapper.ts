import type { EmbeddingDto } from '@buywise/dtos/ai';
import type { MappableDocument } from '#infra/database/lean-document.js';
import type { EmbeddingDocument } from './embedding.schema.js';

export function mapEmbeddingToDto(
  doc: MappableDocument<EmbeddingDocument>,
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
