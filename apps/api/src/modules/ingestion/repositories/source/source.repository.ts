import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type {
  CreateSourceDto,
  PaginatedSourcesDto,
  SourceDto,
  SourceHealthDto,
  SourceQueryDto,
  UpdateSourceDto,
} from '@buywise/dtos/sources';
import type { SourceStatus } from '@buywise/dtos';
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
import { SourceKeyConflictError } from '../../domain/ingestion.errors.js';
import {
  hostnameMatchesDomain,
  normalizeSourceDomain,
} from '../../domain/source.rules.js';
import { mapSourceToDto } from './source.mapper.js';
import { SourceDocument } from './source.schema.js';

@Injectable()
export class SourceRepository {
  constructor(
    @InjectModel(SourceDocument.name)
    private readonly model: Model<SourceDocument>,
  ) {}

  async findById(
    id: string,
    tx?: TransactionContext,
  ): Promise<SourceDto | null> {
    if (!Types.ObjectId.isValid(id)) {
      return null;
    }
    const session = TransactionService.unwrapSession(tx);
    const doc = await this.model
      .findById(new Types.ObjectId(id))
      .session(session ?? null)
      .lean()
      .exec();
    return doc ? mapSourceToDto(doc) : null;
  }

  async findByIds(ids: readonly string[]): Promise<SourceDto[]> {
    const objectIds = [...new Set(ids)]
      .filter((id) => Types.ObjectId.isValid(id))
      .map((id) => new Types.ObjectId(id));
    if (objectIds.length === 0) {
      return [];
    }
    const docs = await this.model
      .find({ _id: { $in: objectIds } })
      .lean()
      .exec();
    return docs.map(mapSourceToDto);
  }

  async findByKey(
    key: string,
    tx?: TransactionContext,
  ): Promise<SourceDto | null> {
    const session = TransactionService.unwrapSession(tx);
    const doc = await this.model
      .findOne({ key })
      .session(session ?? null)
      .lean()
      .exec();
    return doc ? mapSourceToDto(doc) : null;
  }

  async findActiveByHostname(hostname: string): Promise<SourceDto | null> {
    const normalizedHost = normalizeSourceDomain(hostname);
    const activeSources = await this.model
      .find({ status: { $in: ['ACTIVE', 'DEGRADED'] } })
      .lean()
      .exec();

    for (const doc of activeSources) {
      if (hostnameMatchesDomain(normalizedHost, doc.domain)) {
        return mapSourceToDto(doc);
      }
    }
    return null;
  }

  async list(
    query: SourceQueryDto,
    opts?: { excludeDisabled?: boolean },
  ): Promise<PaginatedSourcesDto> {
    const filter: QueryFilter<SourceDocument> = {};
    if (query.type) filter.type = query.type;
    if (query.status) {
      filter.status = query.status;
    } else if (opts?.excludeDisabled) {
      filter.status = { $ne: 'DISABLED' };
    }
    if (query.country) filter.countries = query.country;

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

    return buildCursorPage(docs, query.limit, mapSourceToDto);
  }

  async create(
    dto: CreateSourceDto,
    tx?: TransactionContext,
  ): Promise<SourceDto> {
    const session = TransactionService.unwrapSession(tx);
    try {
      const [doc] = await this.model.create(
        [
          {
            key: dto.key,
            name: dto.name,
            type: dto.type,
            domain: dto.domain,
            baseUrl: dto.baseUrl,
            countries: dto.countries,
            ingestion: dto.ingestion,
            adapterKey: dto.adapterKey,
            capabilities: dto.capabilities,
            trust: dto.trust ?? {},
            policy: dto.policy ?? {},
            affiliate: dto.affiliate ?? {},
            health: { consecutiveFailures: 0 },
            status: dto.status,
          },
        ],
        { session },
      );
      if (!doc) {
        throw new Error('Source creation returned no document');
      }
      return mapSourceToDto(doc);
    } catch (err) {
      if (isMongoDuplicateKeyError(err)) {
        throw new SourceKeyConflictError(dto.key);
      }
      throw err;
    }
  }

  async updateById(
    id: string,
    dto: UpdateSourceDto,
    tx?: TransactionContext,
  ): Promise<SourceDto | null> {
    if (!Types.ObjectId.isValid(id)) {
      return null;
    }
    const session = TransactionService.unwrapSession(tx);
    const update: Record<string, unknown> = {};
    if (dto.name !== undefined) update.name = dto.name;
    if (dto.type !== undefined) update.type = dto.type;
    if (dto.domain !== undefined) update.domain = dto.domain;
    if (dto.baseUrl !== undefined) update.baseUrl = dto.baseUrl;
    if (dto.countries !== undefined) update.countries = dto.countries;
    if (dto.ingestion !== undefined) update.ingestion = dto.ingestion;
    if (dto.adapterKey !== undefined) update.adapterKey = dto.adapterKey;
    if (dto.capabilities !== undefined) update.capabilities = dto.capabilities;
    if (dto.trust !== undefined) update.trust = dto.trust;
    if (dto.policy !== undefined) update.policy = dto.policy;
    if (dto.affiliate !== undefined) update.affiliate = dto.affiliate;
    if (dto.status !== undefined) update.status = dto.status;

    const doc = await this.model
      .findByIdAndUpdate(
        new Types.ObjectId(id),
        { $set: update },
        { returnDocument: 'after', runValidators: true, session },
      )
      .lean()
      .exec();
    return doc ? mapSourceToDto(doc) : null;
  }

  async updateHealth(
    id: string,
    input: SourceHealthDto & { status?: SourceStatus },
    tx?: TransactionContext,
  ): Promise<SourceDto | null> {
    if (!Types.ObjectId.isValid(id)) {
      return null;
    }
    const session = TransactionService.unwrapSession(tx);
    const setFields: Record<string, unknown> = {
      'health.consecutiveFailures': input.consecutiveFailures,
    };
    if (input.lastSuccessAt !== undefined) {
      setFields['health.lastSuccessAt'] = new Date(input.lastSuccessAt);
    }
    if (input.lastFailureAt !== undefined) {
      setFields['health.lastFailureAt'] = new Date(input.lastFailureAt);
    }
    if (input.lastError !== undefined) {
      setFields['health.lastError'] = input.lastError;
    }
    if (input.status !== undefined) {
      setFields.status = input.status;
    }

    const doc = await this.model
      .findByIdAndUpdate(
        new Types.ObjectId(id),
        { $set: setFields },
        { returnDocument: 'after', session },
      )
      .exec();
    return doc ? mapSourceToDto(doc) : null;
  }
}
