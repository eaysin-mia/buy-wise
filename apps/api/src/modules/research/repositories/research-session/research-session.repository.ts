import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { CountryCode, CursorPaginationQueryDto } from '@buywise/dtos';
import type {
  ModelInfoDto,
  ParsedPriorityDto,
  ParsedRequirementDto,
} from '@buywise/dtos/ai';
import type {
  ClarificationQuestionDto,
  PaginatedResearchSessionsDto,
  QueryInputType,
  ResearchBudgetDto,
  ResearchMode,
  ResearchSessionDto,
  ResearchSessionIntentDto,
  ResearchStage,
  ResearchStageCountsDto,
  ResearchStageErrorDto,
  ResearchStageStateDto,
  ResearchStatus,
  StageStatus,
} from '@buywise/dtos/research';
import { type Model, type QueryFilter, Types } from 'mongoose';
import {
  buildCursorPage,
  decodeObjectIdCursor,
} from '#infra/database/cursor-pagination.js';
import { isMongoDuplicateKeyError } from '#infra/database/mongo-errors.js';
import {
  type TransactionContext,
  TransactionService,
} from '#infra/database/transaction.service.js';
import { IDEMPOTENCY_WINDOW_MS } from '../../domain/research.rules.js';
import { mapResearchSessionToDto } from './research-session.mapper.js';
import { ResearchSessionDocument } from './research-session.schema.js';

export interface CreateResearchSessionInput {
  readonly userId: string;
  readonly idempotencyKey: string;
  readonly mode: ResearchMode;
  readonly inputType: QueryInputType;
  readonly rawInput: string;
  readonly intent: ResearchSessionIntentDto;
  readonly status: ResearchStatus;
  readonly clarifications?: ClarificationQuestionDto[];
  readonly stages: ResearchStageStateDto[];
  readonly productIds: string[];
  readonly quotaChargedAt?: Date;
}

export interface CreateIdempotentSessionResult {
  readonly session: ResearchSessionDto;
  readonly replayed: boolean;
}

export interface TransitionClarifiedInput {
  readonly sessionId: string;
  readonly userId: string;
  readonly intent: ResearchSessionIntentDto;
  readonly clarifications: ClarificationQuestionDto[];
  readonly chargedAt: Date;
}

export interface MarkRegeneratingInput {
  readonly sessionId: string;
  readonly userId: string;
  readonly stages: ResearchStageStateDto[];
  readonly chargedAt: Date;
}

export interface UpdateProgressInput {
  readonly sessionId: string;
  readonly stages: ResearchStageStateDto[];
  readonly productIds?: readonly string[];
}

export interface FinalizeSuccessInput {
  readonly sessionId: string;
  readonly status: Extract<ResearchStatus, 'COMPLETED' | 'PARTIAL'>;
  readonly stages: ResearchStageStateDto[];
  readonly productIds: readonly string[];
  readonly reportId: string;
  readonly completedAt: Date;
}

export interface MarkFailedInput {
  readonly sessionId: string;
  readonly stages: ResearchStageStateDto[];
  readonly code: string;
  readonly message: string;
  readonly completedAt: Date;
}

interface QuotaAggregationRow {
  readonly total: number;
}

interface MappedIntentDoc {
  readonly categoryId?: Types.ObjectId;
  readonly categoryText?: string | null;
  readonly brandIds: Types.ObjectId[];
  readonly brandNames: string[];
  readonly productIds: Types.ObjectId[];
  readonly productNames: string[];
  readonly variantIds: Types.ObjectId[];
  readonly budget?: ResearchBudgetDto;
  readonly country: CountryCode;
  readonly usage: string[];
  readonly requirements: ParsedRequirementDto[];
  readonly priorities: ParsedPriorityDto[];
  readonly parsedBy: ModelInfoDto;
  readonly parseConfidence: number;
}

interface MappedStageDoc {
  readonly key: ResearchStage;
  readonly status: StageStatus;
  readonly startedAt?: Date;
  readonly finishedAt?: Date;
  readonly counts?: ResearchStageCountsDto;
  readonly error?: ResearchStageErrorDto;
}

function toObjectIds(ids: readonly string[]): Types.ObjectId[] {
  return ids
    .filter((id) => Types.ObjectId.isValid(id))
    .map((id) => new Types.ObjectId(id));
}

function toIntentDoc(intent: ResearchSessionIntentDto): MappedIntentDoc {
  return {
    ...(intent.categoryId && Types.ObjectId.isValid(intent.categoryId)
      ? { categoryId: new Types.ObjectId(intent.categoryId) }
      : {}),
    ...(intent.categoryText !== undefined
      ? { categoryText: intent.categoryText }
      : {}),
    brandIds: toObjectIds(intent.brandIds),
    brandNames: intent.brandNames,
    productIds: toObjectIds(intent.productIds),
    productNames: intent.productNames,
    variantIds: toObjectIds(intent.variantIds),
    ...(intent.budget ? { budget: intent.budget } : {}),
    country: intent.country,
    usage: intent.usage,
    requirements: intent.requirements,
    priorities: intent.priorities,
    parsedBy: intent.parsedBy,
    parseConfidence: intent.parseConfidence,
  };
}

function toStageDocs(
  stages: readonly ResearchStageStateDto[],
): MappedStageDoc[] {
  return stages.map((stage) => ({
    key: stage.key,
    status: stage.status,
    ...(stage.startedAt ? { startedAt: new Date(stage.startedAt) } : {}),
    ...(stage.finishedAt ? { finishedAt: new Date(stage.finishedAt) } : {}),
    ...(stage.counts ? { counts: stage.counts } : {}),
    ...(stage.error ? { error: stage.error } : {}),
  }));
}

@Injectable()
export class ResearchSessionRepository {
  constructor(
    @InjectModel(ResearchSessionDocument.name)
    private readonly model: Model<ResearchSessionDocument>,
  ) {}

  async findById(
    id: string,
    tx?: TransactionContext,
  ): Promise<ResearchSessionDto | null> {
    if (!Types.ObjectId.isValid(id)) {
      return null;
    }
    const doc = await this.model
      .findById(new Types.ObjectId(id))
      .session(TransactionService.unwrapSession(tx) ?? null)
      .lean()
      .exec();
    return doc ? mapResearchSessionToDto(doc) : null;
  }

  async findActiveIdempotencyMatch(
    userId: string,
    idempotencyKey: string,
    nowMs = Date.now(),
  ): Promise<ResearchSessionDto | null> {
    const cutoff = new Date(nowMs - IDEMPOTENCY_WINDOW_MS);
    const doc = await this.model
      .findOne({
        userId,
        idempotencyKey,
        createdAt: { $gt: cutoff },
      })
      .lean()
      .exec();
    return doc ? mapResearchSessionToDto(doc) : null;
  }

  async createWithIdempotency(
    input: CreateResearchSessionInput,
    nowMs = Date.now(),
  ): Promise<CreateIdempotentSessionResult> {
    const cutoff = new Date(nowMs - IDEMPOTENCY_WINDOW_MS);
    await this.model
      .updateMany(
        {
          userId: input.userId,
          idempotencyKey: input.idempotencyKey,
          createdAt: { $lte: cutoff },
        },
        { $unset: { idempotencyKey: 1 } },
      )
      .exec();

    try {
      const [created] = await this.model.create([
        {
          userId: input.userId,
          idempotencyKey: input.idempotencyKey,
          quotaCharges: input.quotaChargedAt ? [input.quotaChargedAt] : [],
          mode: input.mode,
          inputType: input.inputType,
          rawInput: input.rawInput,
          isShared: false,
          intent: toIntentDoc(input.intent),
          status: input.status,
          ...(input.clarifications
            ? { clarifications: input.clarifications }
            : {}),
          stages: toStageDocs(input.stages),
          productIds: toObjectIds(input.productIds),
        },
      ]);
      if (!created) {
        throw new Error('Failed to create researchSession');
      }
      return { session: mapResearchSessionToDto(created), replayed: false };
    } catch (err) {
      if (isMongoDuplicateKeyError(err)) {
        const existing = await this.model
          .findOne({
            userId: input.userId,
            idempotencyKey: input.idempotencyKey,
          })
          .lean()
          .exec();
        if (existing) {
          return { session: mapResearchSessionToDto(existing), replayed: true };
        }
      }
      throw err;
    }
  }

  async countQuotaChargesSince(userId: string, since: Date): Promise<number> {
    const rows = await this.model
      .aggregate<QuotaAggregationRow>([
        { $match: { userId, quotaCharges: { $gte: since } } },
        { $unwind: '$quotaCharges' },
        { $match: { quotaCharges: { $gte: since } } },
        { $count: 'total' },
      ])
      .exec();
    return rows[0]?.total ?? 0;
  }

  async listByUser(
    userId: string,
    query: CursorPaginationQueryDto,
  ): Promise<PaginatedResearchSessionsDto> {
    const filter: QueryFilter<ResearchSessionDocument> = { userId };
    if (query.cursor) {
      const cursorId = decodeObjectIdCursor(query.cursor);
      if (cursorId) {
        filter._id = { $lt: cursorId };
      }
    }

    const docs = await this.model
      .find(filter)
      .sort({ _id: -1 })
      .limit(query.limit + 1)
      .lean()
      .exec();

    return buildCursorPage(docs, query.limit, mapResearchSessionToDto);
  }

  async findByShareToken(
    shareToken: string,
  ): Promise<ResearchSessionDto | null> {
    const doc = await this.model
      .findOne({ shareToken, isShared: true })
      .lean()
      .exec();
    return doc ? mapResearchSessionToDto(doc) : null;
  }

  async transitionClarifiedToQueued(
    input: TransitionClarifiedInput,
  ): Promise<ResearchSessionDto | null> {
    if (!Types.ObjectId.isValid(input.sessionId)) {
      return null;
    }
    const doc = await this.model
      .findOneAndUpdate(
        {
          _id: new Types.ObjectId(input.sessionId),
          userId: input.userId,
          status: 'NEEDS_CLARIFICATION',
        },
        {
          $set: {
            status: 'QUEUED',
            intent: toIntentDoc(input.intent),
            clarifications: input.clarifications,
          },
          $push: {
            quotaCharges: { $each: [input.chargedAt], $slice: -50 },
          },
        },
        { returnDocument: 'after', runValidators: true },
      )
      .lean()
      .exec();
    return doc ? mapResearchSessionToDto(doc) : null;
  }

  async markRegenerating(
    input: MarkRegeneratingInput,
  ): Promise<ResearchSessionDto | null> {
    if (!Types.ObjectId.isValid(input.sessionId)) {
      return null;
    }
    const doc = await this.model
      .findOneAndUpdate(
        {
          _id: new Types.ObjectId(input.sessionId),
          userId: input.userId,
          status: { $nin: ['QUEUED', 'RUNNING', 'CANCELLED'] },
        },
        {
          $set: {
            status: 'QUEUED',
            stages: toStageDocs(input.stages),
          },
          $unset: { failure: 1, completedAt: 1 },
          $push: {
            quotaCharges: { $each: [input.chargedAt], $slice: -50 },
          },
        },
        { returnDocument: 'after', runValidators: true },
      )
      .lean()
      .exec();
    return doc ? mapResearchSessionToDto(doc) : null;
  }

  async markRunning(
    sessionId: string,
    startedAt: Date,
  ): Promise<ResearchSessionDto | null> {
    if (!Types.ObjectId.isValid(sessionId)) {
      return null;
    }
    const doc = await this.model
      .findOneAndUpdate(
        {
          _id: new Types.ObjectId(sessionId),
          status: { $ne: 'CANCELLED' },
        },
        {
          $set: {
            status: 'RUNNING',
            startedAt,
          },
        },
        { returnDocument: 'after', runValidators: true },
      )
      .lean()
      .exec();
    return doc ? mapResearchSessionToDto(doc) : null;
  }

  async updateParsedIntent(
    sessionId: string,
    intent: ResearchSessionIntentDto,
  ): Promise<ResearchSessionDto | null> {
    if (!Types.ObjectId.isValid(sessionId)) {
      return null;
    }
    const doc = await this.model
      .findOneAndUpdate(
        {
          _id: new Types.ObjectId(sessionId),
          status: { $ne: 'CANCELLED' },
        },
        {
          $set: {
            intent: toIntentDoc(intent),
          },
        },
        { returnDocument: 'after', runValidators: true },
      )
      .lean()
      .exec();
    return doc ? mapResearchSessionToDto(doc) : null;
  }

  async transitionToNeedsClarification(input: {
    sessionId: string;
    intent: ResearchSessionIntentDto;
    clarifications: ClarificationQuestionDto[];
  }): Promise<ResearchSessionDto | null> {
    if (!Types.ObjectId.isValid(input.sessionId)) {
      return null;
    }
    const doc = await this.model
      .findOneAndUpdate(
        {
          _id: new Types.ObjectId(input.sessionId),
          status: { $ne: 'CANCELLED' },
        },
        {
          $set: {
            status: 'NEEDS_CLARIFICATION',
            intent: toIntentDoc(input.intent),
            clarifications: input.clarifications,
            quotaCharges: [],
          },
          $unset: { startedAt: 1 },
        },
        { returnDocument: 'after', runValidators: true },
      )
      .lean()
      .exec();
    return doc ? mapResearchSessionToDto(doc) : null;
  }

  async completeEarlyWithReport(input: {
    sessionId: string;
    intent: ResearchSessionIntentDto;
    reportId: string;
    completedAt: Date;
  }): Promise<ResearchSessionDto | null> {
    if (
      !Types.ObjectId.isValid(input.sessionId) ||
      !Types.ObjectId.isValid(input.reportId)
    ) {
      return null;
    }
    const doc = await this.model
      .findOneAndUpdate(
        {
          _id: new Types.ObjectId(input.sessionId),
          status: { $ne: 'CANCELLED' },
        },
        {
          $set: {
            status: 'COMPLETED',
            intent: toIntentDoc(input.intent),
            reportId: new Types.ObjectId(input.reportId),
            completedAt: input.completedAt,
            quotaCharges: [],
          },
        },
        { returnDocument: 'after', runValidators: true },
      )
      .lean()
      .exec();
    return doc ? mapResearchSessionToDto(doc) : null;
  }

  async updateProgress(
    input: UpdateProgressInput,
  ): Promise<ResearchSessionDto | null> {
    if (!Types.ObjectId.isValid(input.sessionId)) {
      return null;
    }
    const doc = await this.model
      .findOneAndUpdate(
        {
          _id: new Types.ObjectId(input.sessionId),
          status: { $ne: 'CANCELLED' },
        },
        {
          $set: {
            stages: toStageDocs(input.stages),
            ...(input.productIds
              ? { productIds: toObjectIds(input.productIds) }
              : {}),
          },
        },
        { returnDocument: 'after', runValidators: true },
      )
      .lean()
      .exec();
    return doc ? mapResearchSessionToDto(doc) : null;
  }

  async finalizeSuccess(
    input: FinalizeSuccessInput,
  ): Promise<ResearchSessionDto | null> {
    if (
      !Types.ObjectId.isValid(input.sessionId) ||
      !Types.ObjectId.isValid(input.reportId)
    ) {
      return null;
    }
    const doc = await this.model
      .findOneAndUpdate(
        {
          _id: new Types.ObjectId(input.sessionId),
          status: { $ne: 'CANCELLED' },
        },
        {
          $set: {
            status: input.status,
            stages: toStageDocs(input.stages),
            productIds: toObjectIds(input.productIds),
            reportId: new Types.ObjectId(input.reportId),
            completedAt: input.completedAt,
          },
        },
        { returnDocument: 'after', runValidators: true },
      )
      .lean()
      .exec();
    return doc ? mapResearchSessionToDto(doc) : null;
  }

  async appendProductIds(
    sessionId: string,
    productIds: readonly string[],
  ): Promise<void> {
    if (!Types.ObjectId.isValid(sessionId) || productIds.length === 0) {
      return;
    }
    const objectIds = toObjectIds(productIds);
    if (objectIds.length === 0) {
      return;
    }
    await this.model
      .updateOne(
        { _id: new Types.ObjectId(sessionId) },
        { $addToSet: { productIds: { $each: objectIds } } },
      )
      .exec();
  }

  async markFailed(input: MarkFailedInput): Promise<ResearchSessionDto | null> {
    if (!Types.ObjectId.isValid(input.sessionId)) {
      return null;
    }
    const doc = await this.model
      .findOneAndUpdate(
        {
          _id: new Types.ObjectId(input.sessionId),
          status: { $ne: 'CANCELLED' },
        },
        {
          $set: {
            status: 'FAILED',
            stages: toStageDocs(input.stages),
            failure: {
              code: input.code,
              message: input.message.slice(0, 500),
            },
            completedAt: input.completedAt,
          },
        },
        { returnDocument: 'after', runValidators: true },
      )
      .lean()
      .exec();
    return doc ? mapResearchSessionToDto(doc) : null;
  }

  async cancelOwned(
    sessionId: string,
    userId: string,
  ): Promise<ResearchSessionDto | null> {
    if (!Types.ObjectId.isValid(sessionId)) {
      return null;
    }
    const doc = await this.model
      .findOneAndUpdate(
        {
          _id: new Types.ObjectId(sessionId),
          userId,
          status: { $in: ['NEEDS_CLARIFICATION', 'QUEUED', 'RUNNING'] },
        },
        {
          $set: {
            status: 'CANCELLED',
            completedAt: new Date(),
          },
        },
        { returnDocument: 'after', runValidators: true },
      )
      .lean()
      .exec();
    return doc ? mapResearchSessionToDto(doc) : null;
  }

  async setShareToken(
    sessionId: string,
    userId: string,
    shareToken: string,
  ): Promise<ResearchSessionDto | null> {
    if (!Types.ObjectId.isValid(sessionId)) {
      return null;
    }
    const doc = await this.model
      .findOneAndUpdate(
        { _id: new Types.ObjectId(sessionId), userId },
        { $set: { isShared: true, shareToken } },
        { returnDocument: 'after', runValidators: true },
      )
      .lean()
      .exec();
    return doc ? mapResearchSessionToDto(doc) : null;
  }

  async revokeShareToken(
    sessionId: string,
    userId: string,
  ): Promise<ResearchSessionDto | null> {
    if (!Types.ObjectId.isValid(sessionId)) {
      return null;
    }
    const doc = await this.model
      .findOneAndUpdate(
        { _id: new Types.ObjectId(sessionId), userId },
        { $set: { isShared: false }, $unset: { shareToken: 1 } },
        { returnDocument: 'after', runValidators: true },
      )
      .lean()
      .exec();
    return doc ? mapResearchSessionToDto(doc) : null;
  }

  async upsertFeedback(
    sessionId: string,
    userId: string,
    productId: string,
    action: 'NOT_INTERESTED' | 'MORE_LIKE_THIS',
    now = new Date(),
  ): Promise<ResearchSessionDto | null> {
    if (
      !Types.ObjectId.isValid(sessionId) ||
      !Types.ObjectId.isValid(productId)
    ) {
      return null;
    }
    const sessionOid = new Types.ObjectId(sessionId);
    const productOid = new Types.ObjectId(productId);
    await this.model
      .updateOne(
        { _id: sessionOid, userId },
        { $pull: { feedback: { productId: productOid } } },
      )
      .exec();
    const doc = await this.model
      .findOneAndUpdate(
        { _id: sessionOid, userId },
        {
          $push: {
            feedback: {
              $each: [{ productId: productOid, action, createdAt: now }],
              $slice: -50,
            },
          },
        },
        { returnDocument: 'after' },
      )
      .lean()
      .exec();
    return doc ? mapResearchSessionToDto(doc) : null;
  }

  async updateOwnedTitle(
    sessionId: string,
    userId: string,
    title: string,
  ): Promise<ResearchSessionDto | null> {
    if (!Types.ObjectId.isValid(sessionId)) {
      return null;
    }
    const doc = await this.model
      .findOneAndUpdate(
        { _id: new Types.ObjectId(sessionId), userId },
        { $set: { title } },
        { returnDocument: 'after', runValidators: true },
      )
      .lean()
      .exec();
    return doc ? mapResearchSessionToDto(doc) : null;
  }

  async deleteOwnedById(
    sessionId: string,
    userId: string,
    tx?: TransactionContext,
  ): Promise<boolean> {
    if (!Types.ObjectId.isValid(sessionId)) {
      return false;
    }
    const session = TransactionService.unwrapSession(tx);
    const res = await this.model
      .deleteOne({ _id: new Types.ObjectId(sessionId), userId }, { session })
      .exec();
    return res.deletedCount > 0;
  }

  async reapStaleRunning(staleBefore: Date, now: Date): Promise<number> {
    const res = await this.model
      .updateMany(
        {
          status: 'RUNNING',
          updatedAt: { $lte: staleBefore },
        },
        {
          $set: {
            status: 'FAILED',
            failure: {
              code: 'TIMEOUT',
              message: 'Research session timed out before completion',
            },
            completedAt: now,
          },
        },
      )
      .exec();
    return res.modifiedCount;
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
