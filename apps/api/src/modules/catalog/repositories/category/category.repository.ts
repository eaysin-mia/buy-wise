import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type {
  CategoryDto,
  CategoryListResponseDto,
  CreateCategoryDto,
  ListCategoriesQueryDto,
  UpdateCategoryDto,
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
import { CategorySlugConflictError } from '../../domain/catalog.errors.js';
import { mapCategoryToDto } from './category.mapper.js';
import { CategoryDocument } from './category.schema.js';

@Injectable()
export class CategoryRepository {
  constructor(
    @InjectModel(CategoryDocument.name)
    private readonly model: Model<CategoryDocument>,
  ) {}

  async findById(
    id: string,
    tx?: TransactionContext,
  ): Promise<CategoryDto | null> {
    if (!Types.ObjectId.isValid(id)) {
      return null;
    }
    const doc = await this.model
      .findById(new Types.ObjectId(id))
      .session(TransactionService.unwrapSession(tx) ?? null)
      .lean()
      .exec();
    return doc ? mapCategoryToDto(doc) : null;
  }

  async findBySlug(
    slug: string,
    tx?: TransactionContext,
  ): Promise<CategoryDto | null> {
    const doc = await this.model
      .findOne({ slug })
      .session(TransactionService.unwrapSession(tx) ?? null)
      .lean()
      .exec();
    return doc ? mapCategoryToDto(doc) : null;
  }

  async findMany(
    query: ListCategoriesQueryDto,
  ): Promise<CategoryListResponseDto> {
    const filter: QueryFilter<CategoryDocument> = {};
    if (query.parent) {
      filter.parentId = new Types.ObjectId(query.parent);
    }
    const cursorId = decodeObjectIdCursor(query.cursor);
    if (cursorId) {
      filter._id = { $gt: cursorId };
    }

    const docs = await this.model
      .find(filter)
      .sort({ sortOrder: 1, _id: 1 })
      .limit(query.limit + 1)
      .lean()
      .exec();

    return buildCursorPage(docs, query.limit, mapCategoryToDto);
  }

  async countChildren(
    parentId: string,
    tx?: TransactionContext,
  ): Promise<number> {
    return this.model
      .countDocuments({ parentId: new Types.ObjectId(parentId) })
      .session(TransactionService.unwrapSession(tx) ?? null)
      .exec();
  }

  async create(
    data: CreateCategoryDto & {
      ancestorIds: string[];
      depth: number;
      path: string;
      isLeaf: boolean;
    },
    tx?: TransactionContext,
  ): Promise<CategoryDto> {
    const session = TransactionService.unwrapSession(tx);
    try {
      const [doc] = await this.model.create(
        [
          {
            name: data.name,
            slug: data.slug,
            parentId: data.parentId
              ? new Types.ObjectId(data.parentId)
              : undefined,
            ancestorIds: data.ancestorIds.map((id) => new Types.ObjectId(id)),
            depth: data.depth,
            path: data.path,
            isLeaf: data.isLeaf,
            variantOptionKeys: data.variantOptionKeys,
            defaultComparisonKeys: data.defaultComparisonKeys,
            sortOrder: data.sortOrder,
            status: data.status,
          },
        ],
        { session: session ?? undefined },
      );
      if (!doc) {
        throw new Error('Failed to create category');
      }
      return mapCategoryToDto(doc);
    } catch (err) {
      if (isMongoDuplicateKeyError(err)) {
        throw new CategorySlugConflictError(data.slug);
      }
      throw err;
    }
  }

  async setLeaf(
    id: string,
    isLeaf: boolean,
    tx?: TransactionContext,
  ): Promise<void> {
    const session = TransactionService.unwrapSession(tx);
    await this.model
      .updateOne(
        { _id: new Types.ObjectId(id) },
        { $set: { isLeaf } },
        { session: session ?? undefined },
      )
      .exec();
  }

  async updateById(
    id: string,
    patch: UpdateCategoryDto & {
      ancestorIds?: string[];
      depth?: number;
      path?: string;
    },
    tx?: TransactionContext,
  ): Promise<CategoryDto | null> {
    if (!Types.ObjectId.isValid(id)) {
      return null;
    }
    const session = TransactionService.unwrapSession(tx);
    const $set: Record<string, unknown> = {};
    if (patch.name !== undefined) {
      $set.name = patch.name;
    }
    if (patch.parentId !== undefined) {
      $set.parentId = new Types.ObjectId(patch.parentId);
    }
    if (patch.ancestorIds !== undefined) {
      $set.ancestorIds = patch.ancestorIds.map((a) => new Types.ObjectId(a));
    }
    if (patch.depth !== undefined) {
      $set.depth = patch.depth;
    }
    if (patch.path !== undefined) {
      $set.path = patch.path;
    }
    if (patch.variantOptionKeys !== undefined) {
      $set.variantOptionKeys = patch.variantOptionKeys;
    }
    if (patch.defaultComparisonKeys !== undefined) {
      $set.defaultComparisonKeys = patch.defaultComparisonKeys;
    }
    if (patch.sortOrder !== undefined) {
      $set.sortOrder = patch.sortOrder;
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
    return doc ? mapCategoryToDto(doc) : null;
  }
}
