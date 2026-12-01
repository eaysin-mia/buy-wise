import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { ListingStatus } from '@buywise/dtos';
import type {
  AdminListingQueryDto,
  ListingDto,
  PaginatedListingsDto,
  ProductListingsQueryDto,
} from '@buywise/dtos/listings';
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
import { mapListingToDto } from './listing.mapper.js';
import {
  ListingDocument,
  type ListingHydratedDocument,
} from './listing.schema.js';

@Injectable()
export class ListingRepository {
  constructor(
    @InjectModel(ListingDocument.name)
    private readonly model: Model<ListingHydratedDocument>,
  ) {}

  async findById(
    id: string,
    session?: ClientSession,
  ): Promise<ListingDto | null> {
    if (!Types.ObjectId.isValid(id)) {
      return null;
    }
    const doc = await this.model
      .findById(new Types.ObjectId(id))
      .session(session ?? null)
      .exec();
    return doc ? mapListingToDto(doc) : null;
  }

  async findForProduct(
    productId: string,
    query: ProductListingsQueryDto,
  ): Promise<ListingDto[]> {
    const filter: FilterQuery<ListingHydratedDocument> = {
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

    const docs = await this.model.find(filter).sort(sortSpec).exec();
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
      .exec();
    return docs.map(mapListingToDto);
  }

  async listAdminQueue(
    query: AdminListingQueryDto,
  ): Promise<PaginatedListingsDto> {
    const filter: FilterQuery<ListingHydratedDocument> = {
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
      .exec();

    return buildCursorPage(docs, query.limit, mapListingToDto);
  }

  async confirmMatch(
    id: string,
    input: { productId: string; variantId: string; decidedBy: string },
    session?: ClientSession,
  ): Promise<ListingDto | null> {
    if (!Types.ObjectId.isValid(id)) return null;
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
        { new: true, session },
      )
      .exec();
    return doc ? mapListingToDto(doc) : null;
  }

  async rejectMatch(
    id: string,
    input: { decidedBy: string; reason?: string },
    session?: ClientSession,
  ): Promise<ListingDto | null> {
    if (!Types.ObjectId.isValid(id)) return null;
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
        { new: true, session },
      )
      .exec();
    return doc ? mapListingToDto(doc) : null;
  }

  async setStatus(
    id: string,
    status: ListingStatus,
    session?: ClientSession,
  ): Promise<ListingDto | null> {
    if (!Types.ObjectId.isValid(id)) return null;
    const doc = await this.model
      .findByIdAndUpdate(
        new Types.ObjectId(id),
        { $set: { status } },
        { new: true, session },
      )
      .exec();
    return doc ? mapListingToDto(doc) : null;
  }
}
