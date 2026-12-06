import type { ResearchSessionDto } from '@buywise/dtos/research';
import type { MappableDocument } from '#infra/database/lean-document.js';
import type { ResearchSessionDocument } from './research-session.schema.js';

export function mapResearchSessionToDto(
  doc: MappableDocument<ResearchSessionDocument>,
): ResearchSessionDto {
  return {
    id: doc._id.toHexString(),
    userId: doc.userId,
    mode: doc.mode,
    inputType: doc.inputType,
    rawInput: doc.rawInput,
    ...(doc.title ? { title: doc.title } : {}),
    isShared: doc.isShared,
    ...(doc.shareToken ? { shareToken: doc.shareToken } : {}),
    intent: {
      ...(doc.intent.categoryId
        ? { categoryId: doc.intent.categoryId.toHexString() }
        : {}),
      ...(doc.intent.categoryText !== undefined
        ? { categoryText: doc.intent.categoryText }
        : {}),
      brandIds: doc.intent.brandIds.map((id) => id.toHexString()),
      brandNames: doc.intent.brandNames,
      productIds: doc.intent.productIds.map((id) => id.toHexString()),
      productNames: doc.intent.productNames,
      variantIds: doc.intent.variantIds.map((id) => id.toHexString()),
      ...(doc.intent.budget ? { budget: doc.intent.budget } : {}),
      country: doc.intent.country,
      usage: doc.intent.usage,
      requirements: doc.intent.requirements,
      priorities: doc.intent.priorities,
      parsedBy: doc.intent.parsedBy,
      parseConfidence: doc.intent.parseConfidence,
    },
    status: doc.status,
    ...(doc.clarifications ? { clarifications: doc.clarifications } : {}),
    stages: doc.stages.map((stage) => ({
      key: stage.key,
      status: stage.status,
      ...(stage.startedAt ? { startedAt: stage.startedAt.toISOString() } : {}),
      ...(stage.finishedAt
        ? { finishedAt: stage.finishedAt.toISOString() }
        : {}),
      ...(stage.counts ? { counts: stage.counts } : {}),
      ...(stage.error ? { error: stage.error } : {}),
    })),
    productIds: doc.productIds.map((id) => id.toHexString()),
    feedback: (doc.feedback ?? []).map((item) => ({
      productId: item.productId.toHexString(),
      action: item.action,
      createdAt: item.createdAt.toISOString(),
    })),
    ...(doc.reportId ? { reportId: doc.reportId.toHexString() } : {}),
    ...(doc.failure ? { failure: doc.failure } : {}),
    ...(doc.startedAt ? { startedAt: doc.startedAt.toISOString() } : {}),
    ...(doc.completedAt ? { completedAt: doc.completedAt.toISOString() } : {}),
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}
