import { Injectable } from '@nestjs/common';
import type {
  AdminAuditLogDto,
  AuditLogListResponseDto,
  AuditLogQueryDto,
  CreateAdminAuditLogDto,
} from '@buywise/dtos/admin';
import type { ClientSession } from 'mongoose';
import { AdminAuditLogRepository } from '../repositories/admin-audit-log.repository.js';

@Injectable()
export class AdminAuditLogService {
  constructor(private readonly repository: AdminAuditLogRepository) {}

  async record(
    entry: CreateAdminAuditLogDto,
    session?: ClientSession,
  ): Promise<AdminAuditLogDto> {
    return this.repository.create(entry, session);
  }

  async list(query: AuditLogQueryDto): Promise<AuditLogListResponseDto> {
    return this.repository.findMany(query);
  }
}
