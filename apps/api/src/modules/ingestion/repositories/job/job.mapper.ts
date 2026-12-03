import type { JobDto, JobPayloadDto } from '@buywise/dtos/sources';
import type { MappableDocument } from '#infra/database/lean-document.js';
import type { JobDocument, JobPayloadSubdocument } from './job.schema.js';

function mapJobPayload(payload?: JobPayloadSubdocument): JobPayloadDto {
  if (!payload) return {};
  return {
    ...(payload.sourceId ? { sourceId: payload.sourceId } : {}),
    ...(payload.productId ? { productId: payload.productId } : {}),
    ...(payload.variantId ? { variantId: payload.variantId } : {}),
    ...(payload.listingId ? { listingId: payload.listingId } : {}),
    ...(payload.researchSessionId
      ? { researchSessionId: payload.researchSessionId }
      : {}),
    ...(payload.url ? { url: payload.url } : {}),
    ...(payload.query ? { query: payload.query } : {}),
    ...(payload.trigger ? { trigger: payload.trigger } : {}),
    ...(payload.kind ? { kind: payload.kind } : {}),
  };
}

export function mapJobToDto(doc: MappableDocument<JobDocument>): JobDto {
  return {
    id: doc._id.toHexString(),
    type: doc.type,
    payload: mapJobPayload(doc.payload),
    status: doc.status,
    isLive: doc.isLive,
    runAt: doc.runAt.toISOString(),
    attempts: doc.attempts,
    maxAttempts: doc.maxAttempts,
    ...(doc.lockedBy ? { lockedBy: doc.lockedBy } : {}),
    ...(doc.lockedUntil ? { lockedUntil: doc.lockedUntil.toISOString() } : {}),
    ...(doc.dedupeKey ? { dedupeKey: doc.dedupeKey } : {}),
    ...(doc.lastError ? { lastError: doc.lastError } : {}),
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
    expiresAt: doc.expiresAt.toISOString(),
  };
}
