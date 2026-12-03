import { Controller, Get, Query } from '@nestjs/common';
import {
  type AuditLogListResponseDto,
  type AuditLogQueryDto,
  AuditLogQuerySchema,
  type StorageStatsResponseDto,
} from '@buywise/dtos/admin';
import { Roles } from '#infra/auth/auth.decorators.js';
import { AdminAuditLogService } from './application/admin-audit-log.service.js';
import { AdminStorageService } from './application/admin-storage.service.js';

@Controller('v1/admin')
export class AdminController {
  constructor(
    private readonly auditLogs: AdminAuditLogService,
    private readonly storage: AdminStorageService,
  ) {}

  @Get('audit')
  @Roles('admin')
  async listAuditLogs(
    @Query({ schema: AuditLogQuerySchema }) query: AuditLogQueryDto,
  ): Promise<AuditLogListResponseDto> {
    return this.auditLogs.list(query);
  }

  @Get('storage')
  @Roles('admin')
  getStorageStats(): Promise<StorageStatsResponseDto> {
    return this.storage.getStorageStats();
  }
}
