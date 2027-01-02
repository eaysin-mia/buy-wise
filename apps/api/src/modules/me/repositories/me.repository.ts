import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type {
  ListSavedProductsQueryDto,
  SavedProductDto,
  UpdateSavedProductDto,
  UpsertUserPreferenceDto,
  UserPreferenceDto,
} from '@buywise/dtos/me';
import { Model, type QueryFilter, Types } from 'mongoose';
import { toSavedProductDto, toUserPreferenceDto } from './me.mapper.js';
import {
  SavedProduct,
  type SavedProductDocument,
} from './saved-product.schema.js';
import {
  UserPreference,
  type UserPreferenceDocument,
} from './user-preference.schema.js';

function isMongoDuplicateKeyError(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as { code?: unknown }).code === 11000
  );
}

@Injectable()
export class MeRepository {
  constructor(
    @InjectModel(UserPreference.name)
    private readonly preferenceModel: Model<UserPreferenceDocument>,
    @InjectModel(SavedProduct.name)
    private readonly savedModel: Model<SavedProductDocument>,
  ) {}

  async findPreferenceByUser(
    userId: string,
  ): Promise<UserPreferenceDto | null> {
    const doc = await this.preferenceModel.findOne({ userId }).exec();
    return doc ? toUserPreferenceDto(doc) : null;
  }

  async upsertPreference(
    userId: string,
    input: UpsertUserPreferenceDto,
  ): Promise<UserPreferenceDto> {
    const setFields: Record<string, unknown> = {};
    const unsetFields: Record<string, 1> = {};

    const scalarKeys = [
      'country',
      'currency',
      'locale',
      'budgetSensitivity',
      'longevityPreference',
      'repairabilityImportance',
      'warrantyImportance',
      'localSellerPreference',
      'premiumPreference',
    ] as const;

    for (const key of scalarKeys) {
      const val = input[key];
      if (val === undefined) continue;
      if (val === null) {
        unsetFields[key] = 1;
      } else {
        setFields[key] = val;
      }
    }

    if (input.preferredBrandIds !== undefined) {
      setFields.preferredBrandIds = input.preferredBrandIds.map(
        (id) => new Types.ObjectId(id),
      );
    }
    if (input.avoidedBrandIds !== undefined) {
      setFields.avoidedBrandIds = input.avoidedBrandIds.map(
        (id) => new Types.ObjectId(id),
      );
    }
    if (input.notifications !== undefined) {
      setFields.notifications = {
        email: input.notifications.email,
        webPush: Boolean(input.notifications.webPush),
        inApp: input.notifications.inApp,
      };
    }

    const update: Record<string, unknown> = {};
    if (Object.keys(setFields).length > 0) {
      update.$set = setFields;
    }
    if (Object.keys(unsetFields).length > 0) {
      update.$unset = unsetFields;
    }
    if (Object.keys(update).length === 0) {
      update.$setOnInsert = { userId };
    }

    const doc = await this.preferenceModel
      .findOneAndUpdate({ userId }, update, {
        upsert: true,
        returnDocument: 'after',
      })
      .exec();

    return toUserPreferenceDto(doc);
  }

  async countSavedByUser(userId: string): Promise<number> {
    return this.savedModel.countDocuments({ userId }).exec();
  }

  async findSavedByIdempotencyKey(
    userId: string,
    idempotencyKey: string,
    windowStart: Date,
  ): Promise<SavedProductDto | null> {
    const doc = await this.savedModel
      .findOne({
        userId,
        idempotencyKey,
        createdAt: { $gte: windowStart },
      })
      .exec();
    return doc ? toSavedProductDto(doc) : null;
  }

  async findSavedByVariant(
    userId: string,
    variantId: string,
    country: string,
  ): Promise<SavedProductDto | null> {
    const doc = await this.savedModel
      .findOne({
        userId,
        variantId: new Types.ObjectId(variantId),
        country,
      })
      .exec();
    return doc ? toSavedProductDto(doc) : null;
  }

  async createOrReplaySaved(input: {
    readonly userId: string;
    readonly productId: string;
    readonly variantId: string;
    readonly country: string;
    readonly preferredSellerIds: readonly string[];
    readonly notes?: string;
    readonly tags: readonly string[];
    readonly trackingEnabled: boolean;
    readonly idempotencyKey: string;
  }): Promise<SavedProductDto> {
    try {
      const doc = await this.savedModel.create({
        userId: input.userId,
        productId: new Types.ObjectId(input.productId),
        variantId: new Types.ObjectId(input.variantId),
        country: input.country,
        preferredSellerIds: input.preferredSellerIds.map(
          (id) => new Types.ObjectId(id),
        ),
        notes: input.notes,
        tags: [...input.tags],
        tracking: {
          enabled: input.trackingEnabled,
          enabledAt: input.trackingEnabled ? new Date() : undefined,
        },
        idempotencyKey: input.idempotencyKey,
      });
      return toSavedProductDto(doc);
    } catch (err) {
      if (isMongoDuplicateKeyError(err)) {
        const existingByKey = await this.savedModel
          .findOne({
            userId: input.userId,
            idempotencyKey: input.idempotencyKey,
          })
          .exec();
        if (existingByKey) {
          return toSavedProductDto(existingByKey);
        }
        const existingByVariant = await this.findSavedByVariant(
          input.userId,
          input.variantId,
          input.country,
        );
        if (existingByVariant) {
          return existingByVariant;
        }
      }
      throw err;
    }
  }

  async listSaved(
    userId: string,
    query: ListSavedProductsQueryDto,
  ): Promise<{ items: SavedProductDto[]; nextCursor: string | null }> {
    const filter: QueryFilter<SavedProductDocument> = { userId };
    if (query.trackingOnly) {
      filter['tracking.enabled'] = true;
    }
    if (query.cursor && Types.ObjectId.isValid(query.cursor)) {
      filter._id = { $lt: new Types.ObjectId(query.cursor) };
    }
    const limit = Math.min(query.limit, 50);
    const docs = await this.savedModel
      .find(filter)
      .sort({ _id: -1 })
      .limit(limit + 1)
      .exec();

    const hasMore = docs.length > limit;
    const sliced = hasMore ? docs.slice(0, limit) : docs;
    return {
      items: sliced.map(toSavedProductDto),
      nextCursor: hasMore ? (sliced.at(-1)?._id.toString() ?? null) : null,
    };
  }

  async updateSaved(
    userId: string,
    id: string,
    input: UpdateSavedProductDto,
  ): Promise<SavedProductDto | null> {
    if (!Types.ObjectId.isValid(id)) {
      return null;
    }
    const setFields: Record<string, unknown> = {};
    const unsetFields: Record<string, 1> = {};

    if (input.preferredSellerIds !== undefined) {
      setFields.preferredSellerIds = input.preferredSellerIds.map(
        (sid) => new Types.ObjectId(sid),
      );
    }
    if (input.notes === null) {
      unsetFields.notes = 1;
    } else if (input.notes !== undefined) {
      setFields.notes = input.notes;
    }
    if (input.tags !== undefined) {
      setFields.tags = input.tags;
    }
    if (input.tracking !== undefined) {
      setFields['tracking.enabled'] = input.tracking.enabled;
      if (input.tracking.enabled) {
        setFields['tracking.enabledAt'] = new Date();
      }
    }

    const update: Record<string, unknown> = {};
    if (Object.keys(setFields).length > 0) update.$set = setFields;
    if (Object.keys(unsetFields).length > 0) update.$unset = unsetFields;

    const doc = await this.savedModel
      .findOneAndUpdate(
        { _id: new Types.ObjectId(id), userId },
        Object.keys(update).length > 0 ? update : { $set: {} },
        { returnDocument: 'after' },
      )
      .exec();

    return doc ? toSavedProductDto(doc) : null;
  }

  async deleteSaved(userId: string, id: string): Promise<boolean> {
    if (!Types.ObjectId.isValid(id)) {
      return false;
    }
    const res = await this.savedModel
      .deleteOne({ _id: new Types.ObjectId(id), userId })
      .exec();
    return res.deletedCount > 0;
  }
}
