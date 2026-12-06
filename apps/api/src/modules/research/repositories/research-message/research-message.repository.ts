import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { CursorPaginationQueryDto } from '@buywise/dtos';
import type {
  PaginatedResearchMessagesDto,
  ResearchMessageDto,
} from '@buywise/dtos/research';
import { type Model, type QueryFilter, Types } from 'mongoose';
import {
  buildCursorPage,
  decodeObjectIdCursor,
} from '#infra/database/cursor-pagination.js';
import {
  type TransactionContext,
  TransactionService,
} from '#infra/database/transaction.service.js';
import { mapResearchMessageToDto } from './research-message.mapper.js';
import { ResearchMessageDocument } from './research-message.schema.js';

@Injectable()
export class ResearchMessageRepository {
  constructor(
    @InjectModel(ResearchMessageDocument.name)
    private readonly model: Model<ResearchMessageDocument>,
  ) {}

  async create(
    input: Omit<ResearchMessageDto, 'id' | 'createdAt'>,
    tx?: TransactionContext,
  ): Promise<ResearchMessageDto> {
    const session = TransactionService.unwrapSession(tx);
    const [doc] = await this.model.create(
      [
        {
          sessionId: new Types.ObjectId(input.sessionId),
          userId: input.userId,
          role: input.role,
          content: input.content,
          evidenceIds: input.evidenceIds
            .filter((id) => Types.ObjectId.isValid(id))
            .slice(0, 20)
            .map((id) => new Types.ObjectId(id)),
          ...(input.modelInfo ? { modelInfo: input.modelInfo } : {}),
        },
      ],
      { session },
    );
    if (!doc) {
      throw new Error('Failed to create researchMessage');
    }
    return mapResearchMessageToDto(doc);
  }

  async listBySession(
    sessionId: string,
    query: CursorPaginationQueryDto,
  ): Promise<PaginatedResearchMessagesDto> {
    if (!Types.ObjectId.isValid(sessionId)) {
      return { items: [], nextCursor: null };
    }
    const filter: QueryFilter<ResearchMessageDocument> = {
      sessionId: new Types.ObjectId(sessionId),
    };
    if (query.cursor) {
      const cursorId = decodeObjectIdCursor(query.cursor);
      if (cursorId) {
        filter._id = { $gt: cursorId };
      }
    }

    const docs = await this.model
      .find(filter)
      .sort({ _id: 1 })
      .limit(query.limit + 1)
      .lean()
      .exec();

    return buildCursorPage(docs, query.limit, mapResearchMessageToDto);
  }

  async deleteBySessionId(
    sessionId: string,
    tx?: TransactionContext,
  ): Promise<number> {
    if (!Types.ObjectId.isValid(sessionId)) {
      return 0;
    }
    const session = TransactionService.unwrapSession(tx);
    const res = await this.model
      .deleteMany({ sessionId: new Types.ObjectId(sessionId) }, { session })
      .exec();
    return res.deletedCount;
  }

  async reassignUser(
    fromUserId: string,
    toUserId: string,
    tx?: TransactionContext,
  ): Promise<number> {
    if (!fromUserId || !toUserId || fromUserId === toUserId) {
      return 0;
    }
    const session = TransactionService.unwrapSession(tx);
    const res = await this.model
      .updateMany(
        { userId: fromUserId },
        { $set: { userId: toUserId } },
        { session },
      )
      .exec();
    return res.modifiedCount;
  }
}
