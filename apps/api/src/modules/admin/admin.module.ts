import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { InfraModule } from '#infra/infra.module.js';
import { AdminController } from './admin.controller.js';
import { AdminAuditLogService } from './application/admin-audit-log.service.js';
import { AdminStorageService } from './application/admin-storage.service.js';
import { AdminAuditLogRepository } from './repositories/admin-audit-log.repository.js';
import { AdminStorageRepository } from './repositories/admin-storage.repository.js';
import {
  AdminAuditLogDocument,
  AdminAuditLogSchema,
} from './repositories/admin-audit-log.schema.js';

@Module({
  imports: [
    InfraModule,
    MongooseModule.forFeature([
      { name: AdminAuditLogDocument.name, schema: AdminAuditLogSchema },
    ]),
  ],
  controllers: [AdminController],
  providers: [
    AdminAuditLogRepository,
    AdminAuditLogService,
    AdminStorageRepository,
    AdminStorageService,
  ],
  exports: [AdminAuditLogService, AdminStorageService],
})
export class AdminModule {}
