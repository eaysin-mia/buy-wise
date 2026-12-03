import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { CreateSellerDto, SellerDto } from '@buywise/dtos/listings';
import { type Model, Types } from 'mongoose';
import { isMongoDuplicateKeyError } from '#infra/database/mongo-errors.js';
import {
  type TransactionContext,
  TransactionService,
} from '#infra/database/transaction.service.js';
import { normalizeName } from '#modules/catalog/domain/catalog.normalizers.js';
import { SellerSlugConflictError } from '../../domain/listings.errors.js';
import { mapSellerToDto } from './seller.mapper.js';
import { SellerDocument } from './seller.schema.js';

@Injectable()
export class SellerRepository {
  constructor(
    @InjectModel(SellerDocument.name)
    private readonly model: Model<SellerDocument>,
  ) {}

  async findByIds(ids: string[]): Promise<SellerDto[]> {
    const objectIds = ids
      .filter((id) => Types.ObjectId.isValid(id))
      .map((id) => new Types.ObjectId(id));
    if (objectIds.length === 0) return [];
    const docs = await this.model
      .find({ _id: { $in: objectIds } })
      .lean()
      .exec();
    return docs.map(mapSellerToDto);
  }

  async findBySlug(
    slug: string,
    tx?: TransactionContext,
  ): Promise<SellerDto | null> {
    const doc = await this.model
      .findOne({ slug })
      .session(TransactionService.unwrapSession(tx) ?? null)
      .lean()
      .exec();
    return doc ? mapSellerToDto(doc) : null;
  }

  async create(
    dto: CreateSellerDto,
    tx?: TransactionContext,
  ): Promise<SellerDto> {
    const session = TransactionService.unwrapSession(tx);
    try {
      const [doc] = await this.model.create(
        [
          {
            name: dto.name,
            normalizedName: normalizeName(dto.name),
            slug: dto.slug,
            type: dto.type,
            sourceId: new Types.ObjectId(dto.sourceId),
            ...(dto.externalId ? { externalId: dto.externalId } : {}),
            ...(dto.domain ? { domain: dto.domain } : {}),
            ...(dto.url ? { url: dto.url } : {}),
            countries: dto.countries,
            authorizedForBrandIds: dto.authorizedForBrandIds
              .filter((id) => Types.ObjectId.isValid(id))
              .map((id) => new Types.ObjectId(id)),
            trust: {
              ...(dto.trust?.rating !== undefined
                ? { rating: dto.trust.rating }
                : {}),
              ...(dto.trust?.ratingCount !== undefined
                ? { ratingCount: dto.trust.ratingCount }
                : {}),
              ...(dto.trust?.isPlatformVerified !== undefined
                ? { isPlatformVerified: dto.trust.isPlatformVerified }
                : {}),
              ...(dto.trust?.observedAt
                ? { observedAt: new Date(dto.trust.observedAt) }
                : {}),
            },
            status: dto.status,
          },
        ],
        { session },
      );
      if (!doc) {
        throw new Error('Seller creation returned no document');
      }
      return mapSellerToDto(doc);
    } catch (err) {
      if (isMongoDuplicateKeyError(err)) {
        throw new SellerSlugConflictError(dto.slug);
      }
      throw err;
    }
  }

  async findOrCreateForSource(
    dto: CreateSellerDto,
    tx?: TransactionContext,
  ): Promise<SellerDto> {
    const existing = await this.findBySlug(dto.slug, tx);
    if (existing) {
      return existing;
    }
    try {
      return await this.create(dto, tx);
    } catch (err) {
      if (err instanceof SellerSlugConflictError) {
        const raced = await this.findBySlug(dto.slug, tx);
        if (raced) return raced;
      }
      throw err;
    }
  }
}
