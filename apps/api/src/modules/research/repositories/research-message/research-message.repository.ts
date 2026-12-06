import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { CursorPaginationQueryDto } from '@buywise/dtos';
import type {
  ActionProposalDto,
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
          ...(input.actionProposal
            ? { actionProposal: input.actionProposal }
            : {}),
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

  async findByIdAndOwner(
    messageId: string,
    sessionId: string,
    userId: string,
  ): Promise<ResearchMessageDto | null> {
    if (
      !Types.ObjectId.isValid(messageId) ||
      !Types.ObjectId.isValid(sessionId)
    ) {
      return null;
    }
    const doc = await this.model
      .findOne({
        _id: new Types.ObjectId(messageId),
        sessionId: new Types.ObjectId(sessionId),
        userId,
      })
      .lean()
      .exec();
    return doc ? mapResearchMessageToDto(doc) : null;
  }

  async findByActionIdempotencyKey(
    userId: string,
    sessionId: string,
    idempotencyKey: string,
  ): Promise<ResearchMessageDto | null> {
    if (!Types.ObjectId.isValid(sessionId)) {
      return null;
    }
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const doc = await this.model
      .findOne({
        userId,
        sessionId: new Types.ObjectId(sessionId),
        actionIdempotencyKey: idempotencyKey,
        createdAt: { $gte: since },
      })
      .lean()
      .exec();
    return doc ? mapResearchMessageToDto(doc) : null;
  }

  async claimActionForExecution(
    messageId: string,
    sessionId: string,
    userId: string,
    actionId: string,
  ): Promise<ResearchMessageDto | null> {
    if (
      !Types.ObjectId.isValid(messageId) ||
      !Types.ObjectId.isValid(sessionId)
    ) {
      return null;
    }
    const doc = await this.model
      .findOneAndUpdate(
        {
          _id: new Types.ObjectId(messageId),
          sessionId: new Types.ObjectId(sessionId),
          userId,
          'actionProposal.actionId': actionId,
          'actionProposal.status': 'READY_TO_CONFIRM',
        },
        { $set: { 'actionProposal.status': 'EXECUTING' } },
        { returnDocument: 'after' },
      )
      .lean()
      .exec();
    return doc ? mapResearchMessageToDto(doc) : null;
  }

  async markActionExecuted(
    messageId: string,
    actionProposal: ActionProposalDto,
    idempotencyKey: string,
  ): Promise<ResearchMessageDto | null> {
    if (!Types.ObjectId.isValid(messageId)) {
      return null;
    }
    const doc = await this.model
      .findOneAndUpdate(
        { _id: new Types.ObjectId(messageId) },
        {
          $set: {
            actionProposal,
            actionIdempotencyKey: idempotencyKey,
          },
        },
        { returnDocument: 'after' },
      )
      .lean()
      .exec();
    return doc ? mapResearchMessageToDto(doc) : null;
  }

  async rollbackActionToConfirm(messageId: string): Promise<void> {
    if (!Types.ObjectId.isValid(messageId)) {
      return;
    }
    await this.model
      .updateOne(
        {
          _id: new Types.ObjectId(messageId),
          'actionProposal.status': 'EXECUTING',
        },
        { $set: { 'actionProposal.status': 'READY_TO_CONFIRM' } },
      )
      .exec();
  }

  async markActionCancelled(
    messageId: string,
    sessionId: string,
    userId: string,
    actionId: string,
  ): Promise<ResearchMessageDto | null> {
    if (
      !Types.ObjectId.isValid(messageId) ||
      !Types.ObjectId.isValid(sessionId)
    ) {
      return null;
    }
    const doc = await this.model
      .findOneAndUpdate(
        {
          _id: new Types.ObjectId(messageId),
          sessionId: new Types.ObjectId(sessionId),
          userId,
          'actionProposal.actionId': actionId,
          'actionProposal.status': { $in: ['NEEDS_INPUT', 'READY_TO_CONFIRM'] },
        },
        { $set: { 'actionProposal.status': 'CANCELLED' } },
        { returnDocument: 'after' },
      )
      .lean()
      .exec();
    return doc ? mapResearchMessageToDto(doc) : null;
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
