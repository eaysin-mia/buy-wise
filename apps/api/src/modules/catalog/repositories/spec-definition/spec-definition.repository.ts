import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type {
  CreateSpecDefinitionDto,
  SpecDefinitionDto,
  UpdateSpecDefinitionDto,
} from '@buywise/dtos/catalog';
import { type ClientSession, type Model, Types } from 'mongoose';
import { isMongoDuplicateKeyError } from '#infra/database/mongo-errors.js';
import { SpecDefinitionConflictError } from '#modules/catalog/catalog.errors.js';
import { mapSpecDefinitionToDto } from './spec-definition.mapper.js';
import {
  SpecDefinitionDocument,
  type SpecDefinitionHydratedDocument,
} from './spec-definition.schema.js';

@Injectable()
export class SpecDefinitionRepository {
  constructor(
    @InjectModel(SpecDefinitionDocument.name)
    private readonly model: Model<SpecDefinitionHydratedDocument>,
  ) {}

  async findById(
    id: string,
    session?: ClientSession,
  ): Promise<SpecDefinitionDto | null> {
    if (!Types.ObjectId.isValid(id)) {
      return null;
    }
    const doc = await this.model
      .findById(new Types.ObjectId(id))
      .session(session ?? null)
      .exec();
    return doc ? mapSpecDefinitionToDto(doc) : null;
  }

  /**
   * Returns effective specDefinitions for a category: global (`null`) +
   * ancestors (root -> parent) + target category, with closer categories
   * overriding ancestor definitions on `key` collisions.
   */
  async findByCategoryWithAncestors(
    categoryId: string,
    ancestorIds: string[],
  ): Promise<SpecDefinitionDto[]> {
    const chainIds: (Types.ObjectId | null)[] = [
      null,
      ...ancestorIds.map((id) => new Types.ObjectId(id)),
      new Types.ObjectId(categoryId),
    ];

    const docs = await this.model
      .find({ categoryId: { $in: chainIds }, status: 'ACTIVE' })
      .sort({ displayOrder: 1, key: 1 })
      .exec();

    const specificityRank = new Map<string, number>();
    chainIds.forEach((cid, idx) => {
      specificityRank.set(cid ? cid.toHexString() : 'null', idx);
    });

    const resolvedByKey = new Map<
      string,
      { rank: number; dto: SpecDefinitionDto }
    >();
    for (const doc of docs) {
      const rankKey = doc.categoryId ? doc.categoryId.toHexString() : 'null';
      const rank = specificityRank.get(rankKey) ?? -1;
      const existing = resolvedByKey.get(doc.key);
      if (!existing || rank >= existing.rank) {
        resolvedByKey.set(doc.key, {
          rank,
          dto: mapSpecDefinitionToDto(doc),
        });
      }
    }

    return [...resolvedByKey.values()]
      .map((entry) => entry.dto)
      .sort((a, b) => a.displayOrder - b.displayOrder);
  }

  async create(
    dto: CreateSpecDefinitionDto,
    session?: ClientSession,
  ): Promise<SpecDefinitionDto> {
    try {
      const [doc] = await this.model.create(
        [
          {
            ...dto,
            categoryId: dto.categoryId
              ? new Types.ObjectId(dto.categoryId)
              : null,
          },
        ],
        { session: session ?? undefined },
      );
      if (!doc) {
        throw new Error('Failed to create specDefinition');
      }
      return mapSpecDefinitionToDto(doc);
    } catch (err) {
      if (isMongoDuplicateKeyError(err)) {
        throw new SpecDefinitionConflictError(dto.key);
      }
      throw err;
    }
  }

  async updateById(
    id: string,
    patch: UpdateSpecDefinitionDto,
    session?: ClientSession,
  ): Promise<SpecDefinitionDto | null> {
    if (!Types.ObjectId.isValid(id)) {
      return null;
    }
    if (Object.keys(patch).length === 0) {
      return this.findById(id, session);
    }
    const doc = await this.model
      .findOneAndUpdate(
        { _id: new Types.ObjectId(id) },
        { $set: patch },
        { returnDocument: 'after', session: session ?? null },
      )
      .exec();
    return doc ? mapSpecDefinitionToDto(doc) : null;
  }
}
