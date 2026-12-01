import { Injectable } from '@nestjs/common';
import type {
  AdminAuditLogDto,
  AuditLogListResponseDto,
  AuditLogQueryDto,
  CreateAdminAuditLogDto,
} from '@buywise/dtos/admin';
import type { TransactionContext } from '#infra/database/transaction.service.js';
import { AdminAuditLogRepository } from '../repositories/admin-audit-log.repository.js';

@Injectable()
export class AdminAuditLogService {
  constructor(private readonly repository: AdminAuditLogRepository) {}

  async record(
    entry: CreateAdminAuditLogDto,
    tx?: TransactionContext,
  ): Promise<AdminAuditLogDto> {
    return this.repository.create(entry, tx);
  }

  async list(query: AuditLogQueryDto): Promise<AuditLogListResponseDto> {
    return this.repository.findMany(query);
  }
}
