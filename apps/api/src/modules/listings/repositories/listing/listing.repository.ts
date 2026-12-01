import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type {
  Availability,
  Condition,
  FlagSeverity,
  ListingFlag,
  ListingStatus,
  MatchMethod,
  MatchResult,
  MatchState,
} from '@buywise/dtos';
import type {
  AdminListingQueryDto,
  ListingDto,
  PaginatedListingsDto,
  ProductListingsQueryDto,
} from '@buywise/dtos/listings';
import { type Model, type QueryFilter, Types } from 'mongoose';
import {
  buildCursorPage,
  decodeObjectIdCursor,
} from '#infra/database/cursor-pagination.js';
import {
  type TransactionContext,
  TransactionService,
} from '#infra/database/transaction.service.js';
import { mapListingToDto } from './listing.mapper.js';
import { ListingDocument } from './listing.schema.js';

@Injectable()
export class ListingRepository {
  constructor(
    @InjectModel(ListingDocument.name)
    private readonly model: Model<ListingDocument>,
  ) {}

  nextId(): string {
    return new Types.ObjectId().toHexString();
  }

  async findById(
    id: string,
    tx?: TransactionContext,
  ): Promise<ListingDto | null> {
    if (!Types.ObjectId.isValid(id)) {
      return null;
    }
    const doc = await this.model
      .findById(new Types.ObjectId(id))
      .session(TransactionService.unwrapSession(tx) ?? null)
      .lean()
      .exec();
    return doc ? mapListingToDto(doc) : null;
  }

  async findForProduct(
    productId: string,
    query: ProductListingsQueryDto,
  ): Promise<ListingDto[]> {
    const filter: QueryFilter<ListingDocument> = {
      productId: new Types.ObjectId(productId),
      status: 'ACTIVE',
    };
    if (query.variantId && Types.ObjectId.isValid(query.variantId)) {
      filter.variantId = new Types.ObjectId(query.variantId);
    }
    if (query.country) {
      filter.country = query.country;
    }
    if (query.condition === 'NON_NEW') {
      filter.condition = { $in: ['OPEN_BOX', 'REFURBISHED', 'USED'] };
    } else if (query.condition) {
      filter.condition = query.condition;
    }

    const sortSpec: Record<string, 1 | -1> =
      query.sort === 'total'
        ? { 'current.estimatedTotalMinor': 1, 'current.priceMinor': 1 }
        : { 'current.priceMinor': 1 };

    const docs = await this.model.find(filter).sort(sortSpec).lean().exec();
    return docs.map(mapListingToDto);
  }

  async findActiveMatchedOffers(): Promise<ListingDto[]> {
    const docs = await this.model
      .find({
        status: 'ACTIVE',
        productId: { $exists: true },
        variantId: { $exists: true },
        'current.priceMinor': { $gt: 0 },
        'current.availability': { $in: ['IN_STOCK', 'LOW_STOCK'] },
      })
      .lean()
      .exec();
    return docs.map(mapListingToDto);
  }

  async listAdminQueue(
    query: AdminListingQueryDto,
  ): Promise<PaginatedListingsDto> {
    const filter: QueryFilter<ListingDocument> = {
      'match.state': query.matchState,
    };
    if (query.status) {
      filter.status = query.status;
    }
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
      .lean()
      .exec();

    return buildCursorPage(docs, query.limit, mapListingToDto);
  }

  async confirmMatch(
    id: string,
    input: { productId: string; variantId: string; decidedBy: string },
    tx?: TransactionContext,
  ): Promise<ListingDto | null> {
    if (!Types.ObjectId.isValid(id)) return null;
    const session = TransactionService.unwrapSession(tx);
    const doc = await this.model
      .findByIdAndUpdate(
        new Types.ObjectId(id),
        {
          $set: {
            productId: new Types.ObjectId(input.productId),
            variantId: new Types.ObjectId(input.variantId),
            'match.state': 'CONFIRMED',
            'match.method': 'MANUAL',
            'match.confidence': 1,
            'match.decidedBy': input.decidedBy,
            'match.decidedAt': new Date(),
          },
        },
        { returnDocument: 'after', session },
      )
      .exec();
    return doc ? mapListingToDto(doc) : null;
  }

  async rejectMatch(
    id: string,
    input: { decidedBy: string; reason?: string },
    tx?: TransactionContext,
  ): Promise<ListingDto | null> {
    if (!Types.ObjectId.isValid(id)) return null;
    const session = TransactionService.unwrapSession(tx);
    const doc = await this.model
      .findByIdAndUpdate(
        new Types.ObjectId(id),
        {
          $set: {
            'match.state': 'REJECTED',
            'match.decidedBy': input.decidedBy,
            'match.decidedAt': new Date(),
            ...(input.reason ? { 'match.reasons': [input.reason] } : {}),
          },
          $unset: { productId: 1, variantId: 1 },
        },
        { returnDocument: 'after', session },
      )
      .exec();
    return doc ? mapListingToDto(doc) : null;
  }

  async findByListingKey(
    listingKey: string,
    tx?: TransactionContext,
  ): Promise<ListingDto | null> {
    const doc = await this.model
      .findOne({ listingKey })
      .session(TransactionService.unwrapSession(tx) ?? null)
      .lean()
      .exec();
    return doc ? mapListingToDto(doc) : null;
  }

  async upsertIngested(
    input: {
      id?: string;
      listingKey: string;
      sourceId: string;
      sellerId: string;
      externalId?: string;
      url: string;
      canonicalUrl: string;
      isAffiliate: boolean;
      title: string;
      rawAttributes?: Record<string, string>;
      productId?: string;
      variantId?: string;
      match: {
        result: MatchResult;
        state: MatchState;
        method: MatchMethod;
        confidence: number;
        reasons: string[];
        candidateVariantIds?: string[];
      };
      condition: Condition;
      country: string;
      currency: string;
      current: {
        priceMinor?: number;
        listPriceMinor?: number;
        shippingMinor?: number;
        estimatedTotalMinor?: number;
        taxIncluded?: boolean;
        availability: Availability;
      };
      shouldUpdatePriceFields: boolean;
      priceOrAvailabilityChanged: boolean;
      previousCurrent?: {
        priceMinor?: number;
        lastChangedAt: string;
      };
      existingStatus?: ListingStatus;
      flags: Array<{
        code: ListingFlag;
        severity: FlagSeverity;
        detail?: string;
      }>;
      observedAtIso: string;
    },
    tx?: TransactionContext,
  ): Promise<ListingDto> {
    const session = TransactionService.unwrapSession(tx);
    const now = new Date(input.observedAtIso);
    const nextCheckAt = new Date(now.getTime() + 6 * 60 * 60 * 1000);
    const flags = input.flags.slice(0, 10).map((f) => ({
      code: f.code,
      severity: f.severity,
      ...(f.detail ? { detail: f.detail } : {}),
      detectedAt: now,
    }));

    const currentPriceMinor = input.shouldUpdatePriceFields
      ? input.current.priceMinor
      : input.previousCurrent?.priceMinor;
    const lastChangedAt =
      input.priceOrAvailabilityChanged || !input.previousCurrent?.lastChangedAt
        ? now
        : new Date(input.previousCurrent.lastChangedAt);

    const doc = await this.model
      .findOneAndUpdate(
        { listingKey: input.listingKey },
        {
          $set: {
            sourceId: new Types.ObjectId(input.sourceId),
            sellerId: new Types.ObjectId(input.sellerId),
            ...(input.externalId ? { externalId: input.externalId } : {}),
            url: input.url,
            canonicalUrl: input.canonicalUrl,
            isAffiliate: input.isAffiliate,
            title: input.title,
            ...(input.rawAttributes
              ? { rawAttributes: input.rawAttributes }
              : {}),
            ...(input.productId
              ? { productId: new Types.ObjectId(input.productId) }
              : {}),
            ...(input.variantId
              ? { variantId: new Types.ObjectId(input.variantId) }
              : {}),
            match: {
              result: input.match.result,
              state: input.match.state,
              method: input.match.method,
              confidence: input.match.confidence,
              reasons: input.match.reasons,
              ...(input.match.candidateVariantIds
                ? {
                    candidateVariantIds: input.match.candidateVariantIds
                      .filter((id) => Types.ObjectId.isValid(id))
                      .map((id) => new Types.ObjectId(id)),
                  }
                : {}),
              decidedBy: 'SYSTEM',
              decidedAt: now,
            },
            condition: input.condition,
            country: input.country,
            currency: input.currency,
            current: {
              ...(currentPriceMinor !== undefined
                ? { priceMinor: currentPriceMinor }
                : {}),
              ...(input.current.listPriceMinor !== undefined
                ? { listPriceMinor: input.current.listPriceMinor }
                : {}),
              ...(input.current.shippingMinor !== undefined
                ? { shippingMinor: input.current.shippingMinor }
                : {}),
              ...(input.current.estimatedTotalMinor !== undefined
                ? { estimatedTotalMinor: input.current.estimatedTotalMinor }
                : {}),
              ...(input.current.taxIncluded !== undefined
                ? { taxIncluded: input.current.taxIncluded }
                : {}),
              availability: input.current.availability,
              lastChangedAt,
            },
            flags,
            status: input.existingStatus === 'BLOCKED' ? 'BLOCKED' : 'ACTIVE',
            lastCheckedAt: now,
            lastSeenAt: now,
            nextCheckAt,
            failCount: 0,
          },
          $setOnInsert: {
            ...(input.id ? { _id: new Types.ObjectId(input.id) } : {}),
            firstSeenAt: now,
          },
        },
        { upsert: true, returnDocument: 'after', session },
      )
      .exec();

    if (!doc) {
      throw new Error('Listing upsert returned no document');
    }
    return mapListingToDto(doc);
  }

  async setStatus(
    id: string,
    status: ListingStatus,
    tx?: TransactionContext,
  ): Promise<ListingDto | null> {
    if (!Types.ObjectId.isValid(id)) return null;
    const session = TransactionService.unwrapSession(tx);
    const doc = await this.model
      .findByIdAndUpdate(
        new Types.ObjectId(id),
        { $set: { status } },
        { returnDocument: 'after', session },
      )
      .exec();
    return doc ? mapListingToDto(doc) : null;
  }
}
