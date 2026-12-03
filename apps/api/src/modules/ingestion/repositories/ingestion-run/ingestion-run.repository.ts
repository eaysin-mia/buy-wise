import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type {
  IngestionErrorDto,
  IngestionRunCountsDto,
  IngestionRunDto,
  IngestionRunQueryDto,
  IngestionRunTargetDto,
  PaginatedIngestionRunsDto,
} from '@buywise/dtos/sources';
import type { RunKind, RunStatus, RunTrigger } from '@buywise/dtos';
import { type Model, type QueryFilter, Types } from 'mongoose';
import {
  buildCursorPage,
  decodeObjectIdCursor,
} from '#infra/database/cursor-pagination.js';
import { mapIngestionRunToDto } from './ingestion-run.mapper.js';
import { IngestionRunDocument } from './ingestion-run.schema.js';

const RUN_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export interface CreateIngestionRunInput {
  readonly sourceId: string;
  readonly kind: RunKind;
  readonly trigger: RunTrigger;
  readonly target?: IngestionRunTargetDto;
  readonly status: RunStatus;
  readonly counts?: Partial<IngestionRunCountsDto>;
  readonly errors?: readonly IngestionErrorDto[];
  readonly durationMs?: number;
  readonly startedAt?: Date;
  readonly finishedAt?: Date;
}

@Injectable()
export class IngestionRunRepository {
  constructor(
    @InjectModel(IngestionRunDocument.name)
    private readonly model: Model<IngestionRunDocument>,
  ) {}

  async create(input: CreateIngestionRunInput): Promise<IngestionRunDto> {
    const now = new Date();
    const [doc] = await this.model.create([
      {
        sourceId: new Types.ObjectId(input.sourceId),
        kind: input.kind,
        trigger: input.trigger,
        target: {
          ...(input.target?.productId &&
          Types.ObjectId.isValid(input.target.productId)
            ? { productId: new Types.ObjectId(input.target.productId) }
            : {}),
          ...(input.target?.listingId &&
          Types.ObjectId.isValid(input.target.listingId)
            ? { listingId: new Types.ObjectId(input.target.listingId) }
            : {}),
          ...(input.target?.query ? { query: input.target.query } : {}),
        },
        status: input.status,
        counts: {
          fetched: input.counts?.fetched ?? 0,
          parsed: input.counts?.parsed ?? 0,
          created: input.counts?.created ?? 0,
          updated: input.counts?.updated ?? 0,
          unchanged: input.counts?.unchanged ?? 0,
          rejected: input.counts?.rejected ?? 0,
          failed: input.counts?.failed ?? 0,
        },
        errors: (input.errors ?? []).slice(0, 20),
        durationMs: input.durationMs,
        startedAt: input.startedAt,
        finishedAt: input.finishedAt,
        expiresAt: new Date(now.getTime() + RUN_TTL_MS),
      },
    ]);

    if (!doc) {
      throw new Error('IngestionRun creation returned no document');
    }
    return mapIngestionRunToDto(doc);
  }

  async list(query: IngestionRunQueryDto): Promise<PaginatedIngestionRunsDto> {
    const filter: QueryFilter<IngestionRunDocument> = {};
    if (query.sourceId && Types.ObjectId.isValid(query.sourceId)) {
      filter.sourceId = new Types.ObjectId(query.sourceId);
    }
    if (query.status) filter.status = query.status;
    if (query.kind) filter.kind = query.kind;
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

    return buildCursorPage(docs, query.limit, mapIngestionRunToDto);
  }
}
