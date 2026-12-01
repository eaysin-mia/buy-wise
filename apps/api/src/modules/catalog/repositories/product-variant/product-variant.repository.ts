import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type {
  CreateProductVariantDto,
  ProductVariantDto,
  ResolvedSpecDto,
  UpdateProductVariantDto,
} from '@buywise/dtos/catalog';
import { type Model, Types } from 'mongoose';
import { isMongoDuplicateKeyError } from '#infra/database/mongo-errors.js';
import {
  type TransactionContext,
  TransactionService,
} from '#infra/database/transaction.service.js';
import { VariantKeyConflictError } from '../../domain/catalog.errors.js';
import { mapProductVariantToDto } from './product-variant.mapper.js';
import { ProductVariantDocument } from './product-variant.schema.js';
import {
  toImagePersistence,
  toResolvedSpecPersistence,
} from '../shared.schema.js';

@Injectable()
export class ProductVariantRepository {
  constructor(
    @InjectModel(ProductVariantDocument.name)
    private readonly model: Model<ProductVariantDocument>,
  ) {}

  async findById(
    id: string,
    tx?: TransactionContext,
  ): Promise<ProductVariantDto | null> {
    if (!Types.ObjectId.isValid(id)) {
      return null;
    }
    const doc = await this.model
      .findById(new Types.ObjectId(id))
      .session(TransactionService.unwrapSession(tx) ?? null)
      .lean()
      .exec();
    return doc ? mapProductVariantToDto(doc) : null;
  }

  async findByProduct(
    productId: string,
    tx?: TransactionContext,
  ): Promise<ProductVariantDto[]> {
    if (!Types.ObjectId.isValid(productId)) {
      return [];
    }
    const docs = await this.model
      .find({
        productId: new Types.ObjectId(productId),
        status: { $ne: 'MERGED' },
      })
      .sort({ isDefault: -1, _id: 1 })
      .session(TransactionService.unwrapSession(tx) ?? null)
      .lean()
      .exec();
    return docs.map(mapProductVariantToDto);
  }

  async unsetDefaultForProduct(
    productId: string,
    tx: TransactionContext,
  ): Promise<void> {
    const session = TransactionService.unwrapSession(tx);
    await this.model
      .updateMany(
        { productId: new Types.ObjectId(productId), isDefault: true },
        { $set: { isDefault: false } },
        { session },
      )
      .exec();
  }

  async repointSingleToProduct(
    variantId: string,
    toProductId: string,
    tx: TransactionContext,
  ): Promise<void> {
    const session = TransactionService.unwrapSession(tx);
    await this.model
      .updateOne(
        { _id: new Types.ObjectId(variantId) },
        {
          $set: {
            productId: new Types.ObjectId(toProductId),
            isDefault: false,
          },
        },
        { session },
      )
      .exec();
  }

  async create(
    data: CreateProductVariantDto & {
      id?: string;
      productId: string;
      variantKey: string;
    },
    tx?: TransactionContext,
  ): Promise<ProductVariantDto> {
    const session = TransactionService.unwrapSession(tx);
    try {
      const [doc] = await this.model.create(
        [
          {
            ...(data.id ? { _id: new Types.ObjectId(data.id) } : {}),
            productId: new Types.ObjectId(data.productId),
            variantKey: data.variantKey,
            label: data.label,
            options: data.options,
            isDefault: data.isDefault,
            isBundle: data.isBundle,
            bundleNote: data.bundleNote,
            images: data.images.map(toImagePersistence),
            status: data.status,
          },
        ],
        { session: session ?? undefined },
      );
      if (!doc) {
        throw new Error('Failed to create productVariant');
      }
      return mapProductVariantToDto(doc);
    } catch (err) {
      if (isMongoDuplicateKeyError(err)) {
        throw new VariantKeyConflictError(data.variantKey);
      }
      throw err;
    }
  }

  async updateById(
    id: string,
    patch: UpdateProductVariantDto,
    tx?: TransactionContext,
  ): Promise<ProductVariantDto | null> {
    const session = TransactionService.unwrapSession(tx);
    const $set: Record<string, unknown> = {};
    if (patch.label !== undefined) {
      $set.label = patch.label;
    }
    if (patch.isDefault !== undefined) {
      $set.isDefault = patch.isDefault;
    }
    if (patch.isBundle !== undefined) {
      $set.isBundle = patch.isBundle;
    }
    if (patch.bundleNote !== undefined) {
      $set.bundleNote = patch.bundleNote;
    }
    if (patch.images !== undefined) {
      $set.images = patch.images.map(toImagePersistence);
    }
    if (patch.status !== undefined) {
      $set.status = patch.status;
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
    return doc ? mapProductVariantToDto(doc) : null;
  }

  async repointProduct(
    fromProductId: string,
    toProductId: string,
    tx: TransactionContext,
  ): Promise<number> {
    const session = TransactionService.unwrapSession(tx);
    const res = await this.model
      .updateMany(
        { productId: new Types.ObjectId(fromProductId) },
        {
          $set: {
            productId: new Types.ObjectId(toProductId),
            isDefault: false,
          },
        },
        { session },
      )
      .exec();
    return res.modifiedCount;
  }

  async updateResolvedSpecs(
    id: string,
    specOverrides: ResolvedSpecDto[],
    tx?: TransactionContext,
  ): Promise<ProductVariantDto | null> {
    if (!Types.ObjectId.isValid(id)) {
      return null;
    }
    const session = TransactionService.unwrapSession(tx);
    const doc = await this.model
      .findOneAndUpdate(
        { _id: new Types.ObjectId(id) },
        {
          $set: {
            specOverrides: specOverrides.map(toResolvedSpecPersistence),
          },
        },
        { returnDocument: 'after', session: session ?? null },
      )
      .exec();
    return doc ? mapProductVariantToDto(doc) : null;
  }

  async setMerged(
    sourceId: string,
    intoId: string,
    tx: TransactionContext,
  ): Promise<void> {
    const session = TransactionService.unwrapSession(tx);
    await this.model
      .updateOne(
        { _id: new Types.ObjectId(sourceId) },
        {
          $set: {
            status: 'MERGED',
            mergedIntoId: new Types.ObjectId(intoId),
            isDefault: false,
          },
        },
        { session },
      )
      .exec();
  }
}
