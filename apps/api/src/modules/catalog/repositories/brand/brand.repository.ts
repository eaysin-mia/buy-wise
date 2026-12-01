import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type {
  BrandDto,
  BrandListResponseDto,
  CreateBrandDto,
  ListBrandsQueryDto,
  UpdateBrandDto,
} from '@buywise/dtos/catalog';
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
import { BrandSlugConflictError } from '#modules/catalog/catalog.errors.js';
import { mapBrandToDto } from './brand.mapper.js';
import { BrandDocument, type BrandHydratedDocument } from './brand.schema.js';
import { toImagePersistence } from '../shared.schema.js';

@Injectable()
export class BrandRepository {
  constructor(
    @InjectModel(BrandDocument.name)
    private readonly model: Model<BrandHydratedDocument>,
  ) {}

  async findById(
    id: string,
    session?: ClientSession,
  ): Promise<BrandDto | null> {
    if (!Types.ObjectId.isValid(id)) {
      return null;
    }
    const doc = await this.model
      .findById(new Types.ObjectId(id))
      .session(session ?? null)
      .exec();
    return doc ? mapBrandToDto(doc) : null;
  }

  async findBySlug(
    slug: string,
    session?: ClientSession,
  ): Promise<BrandDto | null> {
    const doc = await this.model
      .findOne({ slug })
      .session(session ?? null)
      .exec();
    return doc ? mapBrandToDto(doc) : null;
  }

  async findMany(query: ListBrandsQueryDto): Promise<BrandListResponseDto> {
    const filter: FilterQuery<BrandHydratedDocument> = {};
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
      .exec();

    return buildCursorPage(docs, query.limit, mapBrandToDto);
  }

  async create(
    dto: CreateBrandDto & { normalizedName: string },
    session?: ClientSession,
  ): Promise<BrandDto> {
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
    session?: ClientSession,
  ): Promise<BrandDto | null> {
    if (!Types.ObjectId.isValid(id)) {
      return null;
    }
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
      return this.findById(id, session);
    }

    const doc = await this.model
      .findOneAndUpdate(
        { _id: new Types.ObjectId(id) },
        { $set },
        { returnDocument: 'after', session: session ?? null },
      )
      .exec();
    return doc ? mapBrandToDto(doc) : null;
  }
}
