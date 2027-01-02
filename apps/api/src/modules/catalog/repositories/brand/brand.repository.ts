import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type {
  BrandDto,
  BrandListResponseDto,
  CreateBrandDto,
  ListBrandsQueryDto,
  UpdateBrandDto,
} from '@buywise/dtos/catalog';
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
import { BrandSlugConflictError } from '../../domain/catalog.errors.js';
import { mapBrandToDto } from './brand.mapper.js';
import { BrandDocument } from './brand.schema.js';
import { toImagePersistence } from '../shared.schema.js';

@Injectable()
export class BrandRepository {
  constructor(
    @InjectModel(BrandDocument.name)
    private readonly model: Model<BrandDocument>,
  ) {}

  async findById(
    id: string,
    tx?: TransactionContext,
  ): Promise<BrandDto | null> {
    if (!Types.ObjectId.isValid(id)) {
      return null;
    }
    const doc = await this.model
      .findById(new Types.ObjectId(id))
      .session(TransactionService.unwrapSession(tx) ?? null)
      .lean()
      .exec();
    return doc ? mapBrandToDto(doc) : null;
  }

  async findBySlug(
    slug: string,
    tx?: TransactionContext,
  ): Promise<BrandDto | null> {
    const doc = await this.model
      .findOne({ slug })
      .session(TransactionService.unwrapSession(tx) ?? null)
      .lean()
      .exec();
    return doc ? mapBrandToDto(doc) : null;
  }

  async findByNormalizedNameOrAlias(
    normalizedName: string,
    rawName: string,
    tx?: TransactionContext,
  ): Promise<BrandDto | null> {
    const doc = await this.model
      .findOne({
        status: 'ACTIVE',
        $or: [{ normalizedName }, { aliases: rawName }],
      })
      .session(TransactionService.unwrapSession(tx) ?? null)
      .lean()
      .exec();
    return doc ? mapBrandToDto(doc) : null;
  }

  async findMany(query: ListBrandsQueryDto): Promise<BrandListResponseDto> {
    const filter: QueryFilter<BrandDocument> = {
      status: 'ACTIVE',
    };
    if (query.prefix) {
      const escaped = query.prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.normalizedName = { $regex: `^${escaped.toLowerCase()}` };
    }
    const cursorId = decodeObjectIdCursor(query.cursor);
    if (cursorId) {
      filter._id = { $gt: cursorId };
    }

    const docs = await this.model
      .find(filter)
      .sort({ _id: 1 })
      .limit(query.limit + 1)
      .lean()
      .exec();

    return buildCursorPage(docs, query.limit, mapBrandToDto);
  }

  async create(
    dto: CreateBrandDto & { normalizedName: string },
    tx?: TransactionContext,
  ): Promise<BrandDto> {
    const session = TransactionService.unwrapSession(tx);
    try {
      const [doc] = await this.model.create(
        [
          {
            name: dto.name,
            normalizedName: dto.normalizedName,
            slug: dto.slug,
            aliases: dto.aliases,
            websiteUrl: dto.websiteUrl,
            logo: dto.logo ? toImagePersistence(dto.logo) : undefined,
            status: dto.status,
          },
        ],
        { session: session ?? undefined },
      );
      if (!doc) {
        throw new Error('Failed to create brand');
      }
      return mapBrandToDto(doc);
    } catch (err) {
      if (isMongoDuplicateKeyError(err)) {
        throw new BrandSlugConflictError(dto.slug);
      }
      throw err;
    }
  }

  async updateById(
    id: string,
    patch: Omit<UpdateBrandDto, 'slug'> & { normalizedName?: string },
    tx?: TransactionContext,
  ): Promise<BrandDto | null> {
    if (!Types.ObjectId.isValid(id)) {
      return null;
    }
    const session = TransactionService.unwrapSession(tx);
    const $set: Record<string, unknown> = {};
    if (patch.name !== undefined) {
      $set.name = patch.name;
    }
    if (patch.normalizedName !== undefined) {
      $set.normalizedName = patch.normalizedName;
    }
    if (patch.aliases !== undefined) {
      $set.aliases = patch.aliases;
    }
    if (patch.websiteUrl !== undefined) {
      $set.websiteUrl = patch.websiteUrl;
    }
    if (patch.logo !== undefined) {
      $set.logo = toImagePersistence(patch.logo);
    }
    if (patch.status !== undefined) {
      $set.status = patch.status;
    }

    if (Object.keys($set).length === 0) {
      return this.findById(id, tx);
    }

    const doc = await this.model
      .findOneAndUpdate(
        { _id: new Types.ObjectId(id) },
        { $set },
        {
          returnDocument: 'after',
          runValidators: true,
          session: session ?? null,
        },
      )
      .lean()
      .exec();
    return doc ? mapBrandToDto(doc) : null;
  }
}
