import type { ResearchReportDto } from '@buywise/dtos/research';
import type { MappableDocument } from '#infra/database/lean-document.js';
import type { ResearchReportDocument } from './research-report.schema.js';

export function mapResearchReportToDto(
  doc: MappableDocument<ResearchReportDocument>,
): ResearchReportDto {
  return {
    id: doc._id.toHexString(),
    sessionId: doc.sessionId.toHexString(),
    userId: doc.userId,
    schemaVersion: doc.schemaVersion,
    verdict: doc.verdict,
    blocks: doc.blocks ?? [],
    notices: (doc.notices ?? []).map((n) => ({
      code: n.code,
      ...(n.message ? { message: n.message } : {}),
    })),
    sections: (doc.sections ?? []).map((section) => ({
      key: section.key,
      title: section.title,
      body: section.body,
      claims: section.claims.map((claim) => ({
        text: claim.text,
        support: claim.support,
        claimKind: claim.claimKind,
        evidenceIds: claim.evidenceIds.map((id) => id.toHexString()),
      })),
    })),
    fit: doc.fit.map((item) => ({
      productId: item.productId.toHexString(),
      variantId: item.variantId.toHexString(),
      ...(item.productName ? { productName: item.productName } : {}),
      rank: item.rank,
      passed: item.passed.map((p) => ({
        label: p.label,
        evidenceIds: p.evidenceIds.map((id) => id.toHexString()),
      })),
      tradeoffs: item.tradeoffs.map((t) => ({
        label: t.label,
        evidenceIds: t.evidenceIds.map((id) => id.toHexString()),
      })),
    })),
    priceSnapshot: doc.priceSnapshot.map((snap) => ({
      variantId: snap.variantId.toHexString(),
      listingId: snap.listingId.toHexString(),
      sellerId: snap.sellerId.toHexString(),
      ...(snap.sellerName ? { sellerName: snap.sellerName } : {}),
      priceMinor: snap.priceMinor,
      currency: snap.currency,
      observedAt: snap.observedAt.toISOString(),
    })),
    sources: [],
    dataSnapshotAt: doc.dataSnapshotAt.toISOString(),
    staleAfter: doc.staleAfter.toISOString(),
    modelInfo: doc.modelInfo,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}
