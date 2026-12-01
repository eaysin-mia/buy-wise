import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type {
  CreateProductDto,
  ProductDto,
  ResolvedSpecDto,
  UpdateProductDto,
} from '@buywise/dtos/catalog';
import {
  type ClientSession,
  type FilterQuery,
  type Model,
  Types,
} from 'mongoose';
import { isMongoDuplicateKeyError } from '#infra/database/mongo-errors.js';
import { ProductSlugConflictError } from '#modules/catalog/catalog.errors.js';
import { mapProductToDto } from './product.mapper.js';
import {
  ProductDocument,
  type ProductHydratedDocument,
} from './product.schema.js';
import {
  toImagePersistence,
  toResolvedSpecPersistence,
} from '../shared.schema.js';

@Injectable()
export class ProductRepository {
  constructor(
    @InjectModel(ProductDocument.name)
    private readonly model: Model<ProductHydratedDocument>,
  ) {}

  nextId(): string {
    return new Types.ObjectId().toHexString();
  }

  async findById(
    id: string,
    session?: ClientSession,
  ): Promise<ProductDto | null> {
    if (!Types.ObjectId.isValid(id)) {
      return null;
    }
    const doc = await this.model
      .findById(new Types.ObjectId(id))
      .session(session ?? null)
      .exec();
    return doc ? mapProductToDto(doc) : null;
  }

  async findByIdOrSlug(
    idOrSlug: string,
    session?: ClientSession,
  ): Promise<ProductDto | null> {
    const query = Types.ObjectId.isValid(idOrSlug)
      ? { $or: [{ _id: new Types.ObjectId(idOrSlug) }, { slug: idOrSlug }] }
      : { slug: idOrSlug };

    const doc = await this.model
      .findOne(query)
      .session(session ?? null)
      .exec();
    return doc ? mapProductToDto(doc) : null;
  }

  async create(
    data: CreateProductDto & {
      id?: string;
      normalizedName: string;
      searchText: string;
      defaultVariantId: string;
      variantCount: number;
    },
    session?: ClientSession,
  ): Promise<ProductDto> {
    try {
      const [doc] = await this.model.create(
        [
          {
            ...(data.id ? { _id: new Types.ObjectId(data.id) } : {}),
            brandId: new Types.ObjectId(data.brandId),
            categoryId: new Types.ObjectId(data.categoryId),
            name: data.name,
            normalizedName: data.normalizedName,
            slug: data.slug,
            aliases: data.aliases,
            searchText: data.searchText,
            modelNumber: data.modelNumber,
            seriesName: data.seriesName,
            generation: data.generation,
            description: data.description,
            lifecycle: {
              stage: data.lifecycle.stage,
              ...(data.lifecycle.releasedAt
                ? { releasedAt: new Date(data.lifecycle.releasedAt) }
                : {}),
              ...(data.lifecycle.releasedAtPrecision
                ? { releasedAtPrecision: data.lifecycle.releasedAtPrecision }
                : {}),
              ...(data.lifecycle.discontinuedAt
                ? { discontinuedAt: new Date(data.lifecycle.discontinuedAt) }
                : {}),
            },
            officialUrl: data.officialUrl,
            images: data.images.map(toImagePersistence),
            defaultVariantId: new Types.ObjectId(data.defaultVariantId),
            variantCount: data.variantCount,
            origin: data.origin,
            status: data.status,
          },
        ],
        { session: session ?? undefined },
      );
      if (!doc) {
        throw new Error('Failed to create product');
      }
      return mapProductToDto(doc);
    } catch (err) {
      if (isMongoDuplicateKeyError(err)) {
        throw new ProductSlugConflictError(data.slug);
      }
      throw err;
    }
  }

  async updateById(
    id: string,
    patch: UpdateProductDto & {
      normalizedName?: string;
      searchText?: string;
      defaultVariantId?: string;
    },
    session?: ClientSession,
  ): Promise<ProductDto | null> {
    if (!Types.ObjectId.isValid(id)) {
      return null;
    }
    const $set: Record<string, unknown> = {};
    if (patch.defaultVariantId !== undefined) {
      $set.defaultVariantId = new Types.ObjectId(patch.defaultVariantId);
    }
    if (patch.brandId !== undefined) {
      $set.brandId = new Types.ObjectId(patch.brandId);
    }
    if (patch.categoryId !== undefined) {
      $set.categoryId = new Types.ObjectId(patch.categoryId);
    }
    if (patch.name !== undefined) {
      $set.name = patch.name;
    }
    if (patch.normalizedName !== undefined) {
      $set.normalizedName = patch.normalizedName;
    }
    if (patch.aliases !== undefined) {
      $set.aliases = patch.aliases;
    }
    if (patch.searchText !== undefined) {
      $set.searchText = patch.searchText;
    }
    if (patch.modelNumber !== undefined) {
      $set.modelNumber = patch.modelNumber;
    }
    if (patch.seriesName !== undefined) {
      $set.seriesName = patch.seriesName;
    }
    if (patch.generation !== undefined) {
      $set.generation = patch.generation;
    }
    if (patch.description !== undefined) {
      $set.description = patch.description;
    }
    if (patch.officialUrl !== undefined) {
      $set.officialUrl = patch.officialUrl;
    }
    if (patch.images !== undefined) {
      $set.images = patch.images.map(toImagePersistence);
    }
    if (patch.status !== undefined) {
      $set.status = patch.status;
    }
    if (patch.lifecycle !== undefined) {
      $set.lifecycle = {
        stage: patch.lifecycle.stage,
        ...(patch.lifecycle.releasedAt
          ? { releasedAt: new Date(patch.lifecycle.releasedAt) }
          : {}),
        ...(patch.lifecycle.releasedAtPrecision
          ? { releasedAtPrecision: patch.lifecycle.releasedAtPrecision }
          : {}),
        ...(patch.lifecycle.discontinuedAt
          ? { discontinuedAt: new Date(patch.lifecycle.discontinuedAt) }
          : {}),
      };
    }

    const doc = await this.model
      .findOneAndUpdate(
        { _id: new Types.ObjectId(id) },
        { $set },
        { returnDocument: 'after', session: session ?? null },
      )
      .exec();
    return doc ? mapProductToDto(doc) : null;
  }

  async incrementVariantCount(
    id: string,
    delta: number,
    session?: ClientSession,
  ): Promise<void> {
    await this.model
      .updateOne(
        { _id: new Types.ObjectId(id) },
        { $inc: { variantCount: delta } },
        { session: session ?? undefined },
      )
      .exec();
  }

  async updateResolvedSpecs(
    id: string,
    specs: ResolvedSpecDto[],
    session?: ClientSession,
  ): Promise<ProductDto | null> {
    if (!Types.ObjectId.isValid(id)) {
      return null;
    }
    const doc = await this.model
      .findOneAndUpdate(
        { _id: new Types.ObjectId(id) },
        {
          $set: {
            specs: specs.map(toResolvedSpecPersistence),
            'freshness.specsAt': new Date(),
          },
        },
        { returnDocument: 'after', session: session ?? null },
      )
      .exec();
    return doc ? mapProductToDto(doc) : null;
  }

  async setMerged(
    sourceId: string,
    intoId: string,
    session: ClientSession,
  ): Promise<ProductDto | null> {
    const doc = await this.model
      .findOneAndUpdate(
        { _id: new Types.ObjectId(sourceId) },
        {
          $set: {
            status: 'MERGED',
            mergedIntoId: new Types.ObjectId(intoId),
          },
        },
        { returnDocument: 'after', session },
      )
      .exec();
    return doc ? mapProductToDto(doc) : null;
  }

  async searchActiveCandidates(
    query: string,
    limit = 10,
  ): Promise<ProductDto[]> {
    const trimmed = query.trim();
    if (!trimmed) return [];
    const escaped = trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const exactRegex = new RegExp(escaped, 'i');

    const tokens = trimmed
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((tok) => tok.length >= 2)
      .slice(0, 6);

    const tokenFilters = tokens.map((tok) => {
      const tokEscaped = tok.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return { searchText: new RegExp(tokEscaped, 'i') };
    });

    const orClauses: FilterQuery<ProductHydratedDocument>[] = [
      { modelNumber: exactRegex },
      { normalizedName: exactRegex },
      { searchText: exactRegex },
    ];
    if (tokenFilters.length >= 2) {
      orClauses.push({ $and: tokenFilters.slice(0, 3) });
    } else if (tokenFilters.length === 1 && tokenFilters[0]) {
      orClauses.push(tokenFilters[0]);
    }

    const filter: FilterQuery<ProductHydratedDocument> = {
      status: { $ne: 'MERGED' },
      $or: orClauses,
    };
    const docs = await this.model.find(filter).limit(limit).exec();
    return docs.map(mapProductToDto);
  }

  async claimRefreshLease(
    idOrSlug: string,
    lockDurationMs: number,
  ): Promise<{ acquired: boolean; product: ProductDto } | null> {
    const existing = await this.findByIdOrSlug(idOrSlug);
    if (!existing) {
      return null;
    }

    const nowMs = Date.now();
    const now = new Date(nowMs);
    const lockedUntil = new Date(nowMs + lockDurationMs);

    const claimed = await this.model
      .findOneAndUpdate(
        {
          _id: new Types.ObjectId(existing.id),
          $or: [
            { 'refresh.lockedUntil': { $exists: false } },
            { 'refresh.lockedUntil': { $lte: now } },
          ],
        },
        {
          $set: {
            'refresh.state': 'QUEUED',
            'refresh.lockedUntil': lockedUntil,
            'refresh.lastRequestedAt': now,
          },
          $unset: { 'refresh.lastError': 1 },
        },
        { returnDocument: 'after' },
      )
      .exec();

    if (claimed) {
      return { acquired: true, product: mapProductToDto(claimed) };
    }
    return { acquired: false, product: existing };
  }

  async releaseRefreshState(
    id: string,
    state: 'IDLE' | 'FAILED',
    lastError?: string,
  ): Promise<void> {
    if (!Types.ObjectId.isValid(id)) return;
    const now = new Date();
    await this.model
      .updateOne(
        { _id: new Types.ObjectId(id) },
        {
          $set: {
            'refresh.state': state,
            ...(state === 'IDLE' ? { 'refresh.lastCompletedAt': now } : {}),
            ...(lastError ? { 'refresh.lastError': lastError } : {}),
          },
          $unset: { 'refresh.lockedUntil': 1 },
        },
      )
      .exec();
  }
}
