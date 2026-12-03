import type { EvidenceDto } from '@buywise/dtos/evidence';
import type { MappableDocument } from '#infra/database/lean-document.js';
import type { EvidenceDocument } from './evidence.schema.js';

export function mapEvidenceToDto(
  doc: MappableDocument<EvidenceDocument>,
): EvidenceDto {
  return {
    id: doc._id.toHexString(),
    subject: doc.subject,
    ...(doc.subjectKey ? { subjectKey: doc.subjectKey } : {}),
    ...(doc.productId ? { productId: doc.productId.toHexString() } : {}),
    ...(doc.variantId ? { variantId: doc.variantId.toHexString() } : {}),
    ...(doc.sellerId ? { sellerId: doc.sellerId.toHexString() } : {}),
    ...(doc.listingId ? { listingId: doc.listingId.toHexString() } : {}),
    sourceId: doc.sourceId.toHexString(),
    sourceType: doc.sourceType,
    url: doc.url,
    ...(doc.title ? { title: doc.title } : {}),
    claimKind: doc.claimKind,
    claim: doc.claim,
    ...(doc.value
      ? {
          value: {
            type: doc.value.type,
            ...(doc.value.number !== undefined
              ? { number: doc.value.number }
              : {}),
            ...(doc.value.text !== undefined ? { text: doc.value.text } : {}),
            ...(doc.value.bool !== undefined ? { bool: doc.value.bool } : {}),
            ...(doc.value.min !== undefined ? { min: doc.value.min } : {}),
            ...(doc.value.max !== undefined ? { max: doc.value.max } : {}),
            ...(doc.value.unit ? { unit: doc.value.unit } : {}),
            rawText: doc.value.rawText,
            ...(doc.value.normalizedNumber !== undefined
              ? { normalizedNumber: doc.value.normalizedNumber }
              : {}),
            ...(doc.value.normalizedUnit
              ? { normalizedUnit: doc.value.normalizedUnit }
              : {}),
          },
        }
      : {}),
    ...(doc.context ? { context: doc.context } : {}),
    confidence: doc.confidence,
    status: doc.status,
    ...(doc.supersededById
      ? { supersededById: doc.supersededById.toHexString() }
      : {}),
    observedAt: doc.observedAt.toISOString(),
    ...(doc.snapshot
      ? {
          snapshot: {
            ...(doc.snapshot.storageKey
              ? { storageKey: doc.snapshot.storageKey }
              : {}),
            contentHash: doc.snapshot.contentHash,
            fetchedAt: doc.snapshot.fetchedAt.toISOString(),
          },
        }
      : {}),
    extractedBy: doc.extractedBy,
    ...(doc.modelInfo
      ? {
          modelInfo: {
            provider: doc.modelInfo.provider,
            model: doc.modelInfo.model,
            ...(doc.modelInfo.promptVersion
              ? { promptVersion: doc.modelInfo.promptVersion }
              : {}),
          },
        }
      : {}),
    dedupeKey: doc.dedupeKey,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}
