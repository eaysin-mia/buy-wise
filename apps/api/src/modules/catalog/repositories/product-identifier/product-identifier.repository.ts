import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { IdentifierType } from '@buywise/dtos';
import type {
  CreateProductIdentifierDto,
  ProductIdentifierDto,
} from '@buywise/dtos/catalog';
import { type Model, Types } from 'mongoose';
import { isMongoDuplicateKeyError } from '#infra/database/mongo-errors.js';
import {
  type TransactionContext,
  TransactionService,
} from '#infra/database/transaction.service.js';
import { IdentifierConflictError } from '../../domain/catalog.errors.js';
import { mapProductIdentifierToDto } from './product-identifier.mapper.js';
import { ProductIdentifierDocument } from './product-identifier.schema.js';

@Injectable()
export class ProductIdentifierRepository {
  constructor(
    @InjectModel(ProductIdentifierDocument.name)
    private readonly model: Model<ProductIdentifierDocument>,
  ) {}

  async findByScopedValue(
    type: IdentifierType,
    value: string,
    scopeKey: string,
    tx?: TransactionContext,
  ): Promise<ProductIdentifierDto | null> {
    const doc = await this.model
      .findOne({ type, value, scopeKey })
      .session(TransactionService.unwrapSession(tx) ?? null)
      .lean()
      .exec();
    return doc ? mapProductIdentifierToDto(doc) : null;
  }

  async create(
    data: CreateProductIdentifierDto & {
      productId: string;
      scopeKey: string;
    },
    tx?: TransactionContext,
  ): Promise<ProductIdentifierDto> {
    const session = TransactionService.unwrapSession(tx);
    try {
      const [doc] = await this.model.create(
        [
          {
            type: data.type,
            value: data.value,
            scopeKey: data.scopeKey,
            productId: new Types.ObjectId(data.productId),
            variantId: data.variantId
              ? new Types.ObjectId(data.variantId)
              : undefined,
            originalFormat: data.originalFormat,
            sourceId: data.sourceId
              ? new Types.ObjectId(data.sourceId)
              : undefined,
          },
        ],
        { session: session ?? undefined },
      );
      if (!doc) {
        throw new Error('Failed to create productIdentifier');
      }
      return mapProductIdentifierToDto(doc);
    } catch (err) {
      if (isMongoDuplicateKeyError(err)) {
        throw new IdentifierConflictError(data.type, data.value);
      }
      throw err;
    }
  }

  async deleteByIdAndProduct(
    identifierId: string,
    productId: string,
  ): Promise<boolean> {
    if (
      !Types.ObjectId.isValid(identifierId) ||
      !Types.ObjectId.isValid(productId)
    ) {
      return false;
    }
    const res = await this.model
      .deleteOne({
        _id: new Types.ObjectId(identifierId),
        productId: new Types.ObjectId(productId),
      })
      .exec();
    return res.deletedCount > 0;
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
        { $set: { productId: new Types.ObjectId(toProductId) } },
        { session },
      )
      .exec();
    return res.modifiedCount;
  }

  async repointVariant(
    fromVariantId: string,
    toVariantId: string,
    tx: TransactionContext,
  ): Promise<number> {
    const session = TransactionService.unwrapSession(tx);
    const res = await this.model
      .updateMany(
        { variantId: new Types.ObjectId(fromVariantId) },
        { $set: { variantId: new Types.ObjectId(toVariantId) } },
        { session },
      )
      .exec();
    return res.modifiedCount;
  }
}
