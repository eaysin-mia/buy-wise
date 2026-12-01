import { Controller, Get, Query } from '@nestjs/common';
import {
  type AuditLogListResponseDto,
  type AuditLogQueryDto,
  AuditLogQuerySchema,
} from '@buywise/dtos/admin';
import { Roles } from '#infra/auth/auth.decorators.js';
import { AdminAuditLogService } from './application/admin-audit-log.service.js';

@Controller('v1/admin')
export class AdminController {
  constructor(private readonly auditLogs: AdminAuditLogService) {}

  @Get('audit')
  @Roles('admin')
  async listAuditLogs(
    @Query({ schema: AuditLogQuerySchema }) query: AuditLogQueryDto,
  ): Promise<AuditLogListResponseDto> {
    return this.auditLogs.list(query);
  }
}
