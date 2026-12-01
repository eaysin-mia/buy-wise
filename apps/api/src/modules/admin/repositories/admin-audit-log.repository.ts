import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type {
  AdminAuditLogDto,
  AuditLogListResponseDto,
  AuditLogQueryDto,
  CreateAdminAuditLogDto,
} from '@buywise/dtos/admin';
import type { Model, QueryFilter } from 'mongoose';
import {
  buildCursorPage,
  decodeObjectIdCursor,
} from '#infra/database/cursor-pagination.js';
import {
  type TransactionContext,
  TransactionService,
} from '#infra/database/transaction.service.js';
import { mapAdminAuditLogToDto } from './admin-audit-log.mapper.js';
import { AdminAuditLogDocument } from './admin-audit-log.schema.js';

@Injectable()
export class AdminAuditLogRepository {
  constructor(
    @InjectModel(AdminAuditLogDocument.name)
    private readonly model: Model<AdminAuditLogDocument>,
  ) {}

  async create(
    entry: CreateAdminAuditLogDto,
    tx?: TransactionContext,
  ): Promise<AdminAuditLogDto> {
    const session = TransactionService.unwrapSession(tx);
    const [created] = await this.model.create([entry], {
      session: session ?? undefined,
    });
    if (!created) {
      throw new Error('Failed to create adminAuditLog document');
    }
    return mapAdminAuditLogToDto(created);
  }

  async findMany(query: AuditLogQueryDto): Promise<AuditLogListResponseDto> {
    const filter: QueryFilter<AdminAuditLogDocument> = {};
    if (query.targetType) {
      filter.targetType = query.targetType;
    }
    if (query.targetId) {
      filter.targetId = query.targetId;
    }
    if (query.actorUserId) {
      filter.actorUserId = query.actorUserId;
    }
    const cursorId = decodeObjectIdCursor(query.cursor);
    if (cursorId) {
      filter._id = { $lt: cursorId };
    }

    const docs = await this.model
      .find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .limit(query.limit + 1)
      .lean()
      .exec();

    return buildCursorPage(docs, query.limit, mapAdminAuditLogToDto);
  }
}
