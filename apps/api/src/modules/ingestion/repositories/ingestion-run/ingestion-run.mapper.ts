import type { IngestionRunDto } from '@buywise/dtos/sources';
import type { MappableDocument } from '#infra/database/lean-document.js';
import type { IngestionRunDocument } from './ingestion-run.schema.js';

export function mapIngestionRunToDto(
  doc: MappableDocument<IngestionRunDocument>,
): IngestionRunDto {
  return {
    id: doc._id.toHexString(),
    sourceId: doc.sourceId.toHexString(),
    kind: doc.kind,
    trigger: doc.trigger,
    target: {
      ...(doc.target?.productId
        ? { productId: doc.target.productId.toHexString() }
        : {}),
      ...(doc.target?.listingId
        ? { listingId: doc.target.listingId.toHexString() }
        : {}),
      ...(doc.target?.query ? { query: doc.target.query } : {}),
    },
    status: doc.status,
    counts: {
      fetched: doc.counts?.fetched ?? 0,
      parsed: doc.counts?.parsed ?? 0,
      created: doc.counts?.created ?? 0,
      updated: doc.counts?.updated ?? 0,
      unchanged: doc.counts?.unchanged ?? 0,
      rejected: doc.counts?.rejected ?? 0,
      failed: doc.counts?.failed ?? 0,
    },
    errors: (doc.errors ?? []).slice(0, 20).map((err) => ({
      code: err.code,
      message: err.message,
      ...(err.url ? { url: err.url } : {}),
    })),
    ...(doc.durationMs !== undefined ? { durationMs: doc.durationMs } : {}),
    ...(doc.startedAt ? { startedAt: doc.startedAt.toISOString() } : {}),
    ...(doc.finishedAt ? { finishedAt: doc.finishedAt.toISOString() } : {}),
    createdAt: doc.createdAt.toISOString(),
    expiresAt: doc.expiresAt.toISOString(),
  };
}
