import type { ResearchMessageDto } from '@buywise/dtos/research';
import type { MappableDocument } from '#infra/database/lean-document.js';
import type { ResearchMessageDocument } from './research-message.schema.js';

export function mapResearchMessageToDto(
  doc: MappableDocument<ResearchMessageDocument>,
): ResearchMessageDto {
  return {
    id: doc._id.toHexString(),
    sessionId: doc.sessionId.toHexString(),
    userId: doc.userId,
    role: doc.role,
    content: doc.content,
    evidenceIds: doc.evidenceIds.map((id) => id.toHexString()),
    ...(doc.modelInfo ? { modelInfo: doc.modelInfo } : {}),
    ...(doc.actionProposal ? { actionProposal: doc.actionProposal } : {}),
    createdAt: doc.createdAt.toISOString(),
  };
}
