import type { AdminAuditLogDto } from '@buywise/dtos/admin';
import type { AdminAuditLogHydratedDocument } from './admin-audit-log.schema.js';

export function mapAdminAuditLogToDto(
  doc: AdminAuditLogHydratedDocument,
): AdminAuditLogDto {
  return {
    id: doc._id.toHexString(),
    actorUserId: doc.actorUserId,
    action: doc.action,
    targetType: doc.targetType,
    targetId: doc.targetId,
    summary: doc.summary,
    ...(doc.before ? { before: doc.before } : {}),
    ...(doc.after ? { after: doc.after } : {}),
    ...(doc.ip ? { ip: doc.ip } : {}),
    createdAt: doc.createdAt.toISOString(),
  };
}
