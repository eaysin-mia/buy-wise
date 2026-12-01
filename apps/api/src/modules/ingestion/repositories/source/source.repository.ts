import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type {
  CreateSourceDto,
  PaginatedSourcesDto,
  SourceDto,
  SourceQueryDto,
  UpdateSourceDto,
} from '@buywise/dtos/sources';
import type { SourceStatus } from '@buywise/dtos';
import {
  type ClientSession,
  type FilterQuery,
  type Model,
  Types,
} from 'mongoose';
import {
  buildCursorPage,
  decodeObjectIdCursor,
} from '#infra/database/cursor-pagination.js';
import { isMongoDuplicateKeyError } from '#infra/database/mongo-errors.js';
import { SourceKeyConflictError } from '#modules/ingestion/ingestion.errors.js';
import { mapSourceToDto } from './source.mapper.js';
import {
  SourceDocument,
  type SourceHydratedDocument,
} from './source.schema.js';

@Injectable()
export class SourceRepository {
  constructor(
    @InjectModel(SourceDocument.name)
    private readonly model: Model<SourceHydratedDocument>,
  ) {}

  async findById(
    id: string,
    session?: ClientSession,
  ): Promise<SourceDto | null> {
    if (!Types.ObjectId.isValid(id)) {
      return null;
    }
    const doc = await this.model
      .findById(new Types.ObjectId(id))
      .session(session ?? null)
      .exec();
    return doc ? mapSourceToDto(doc) : null;
  }

  async findByKey(
    key: string,
    session?: ClientSession,
  ): Promise<SourceDto | null> {
    const doc = await this.model
      .findOne({ key })
      .session(session ?? null)
      .exec();
    return doc ? mapSourceToDto(doc) : null;
  }

  async findActiveByHostname(hostname: string): Promise<SourceDto | null> {
    const normalizedHost = hostname
      .trim()
      .toLowerCase()
      .replace(/^www\./, '');
    const activeSources = await this.model
      .find({ status: { $in: ['ACTIVE', 'DEGRADED'] } })
      .exec();

    for (const doc of activeSources) {
      const domain = doc.domain
        .trim()
        .toLowerCase()
        .replace(/^www\./, '');
      if (normalizedHost === domain || normalizedHost.endsWith(`.${domain}`)) {
        return mapSourceToDto(doc);
      }
    }
    return null;
  }

  async list(
    query: SourceQueryDto,
    opts?: { excludeDisabled?: boolean },
  ): Promise<PaginatedSourcesDto> {
    const filter: FilterQuery<SourceHydratedDocument> = {};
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
      .exec();

    return buildCursorPage(docs, query.limit, mapSourceToDto);
  }

  async create(
    dto: CreateSourceDto,
    session?: ClientSession,
  ): Promise<SourceDto> {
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
    session?: ClientSession,
  ): Promise<SourceDto | null> {
    if (!Types.ObjectId.isValid(id)) {
      return null;
    }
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
        { returnDocument: 'after', session },
      )
      .exec();
    return doc ? mapSourceToDto(doc) : null;
  }

  async updateHealth(
    id: string,
    input: {
      consecutiveFailures: number;
      lastSuccessAt?: string;
      lastFailureAt?: string;
      lastError?: string;
      status?: SourceStatus;
    },
    session?: ClientSession,
  ): Promise<SourceDto | null> {
    if (!Types.ObjectId.isValid(id)) {
      return null;
    }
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
