import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Condition, PriceStatus } from '@buywise/dtos';
import type {
  PriceWindowStatsDto,
  VariantPriceSummaryDto,
} from '@buywise/dtos/prices';
import { type Model, Types } from 'mongoose';
import { mapVariantPriceSummaryToDto } from './variant-price-summary.mapper.js';
import {
  VariantPriceSummaryDocument,
  type VariantPriceSummaryHydratedDocument,
} from './variant-price-summary.schema.js';

@Injectable()
export class VariantPriceSummaryRepository {
  constructor(
    @InjectModel(VariantPriceSummaryDocument.name)
    private readonly model: Model<VariantPriceSummaryHydratedDocument>,
  ) {}

  async findOne(input: {
    variantId: string;
    country: string;
    currency: string;
    condition: Condition;
  }): Promise<VariantPriceSummaryDto | null> {
    if (!Types.ObjectId.isValid(input.variantId)) {
      return null;
    }
    const doc = await this.model
      .findOne({
        variantId: new Types.ObjectId(input.variantId),
        country: input.country,
        currency: input.currency,
        condition: input.condition,
      })
      .exec();
    return doc ? mapVariantPriceSummaryToDto(doc) : null;
  }

  async upsertSummary(input: {
    variantId: string;
    productId: string;
    country: string;
    currency: string;
    condition: Condition;
    currentLowest?: {
      priceMinor: number;
      totalMinor?: number;
      listingId: string;
      sellerId: string;
      observedAt: string;
    };
    offerCount: number;
    inStockOfferCount: number;
    allTime: {
      lowestMinor?: number;
      lowestAt?: string;
      highestMinor?: number;
      highestAt?: string;
    };
    windows: {
      d30?: PriceWindowStatsDto;
      d90?: PriceWindowStatsDto;
      d365?: PriceWindowStatsDto;
    };
    changePct: {
      d7?: number;
      d30?: number;
      d90?: number;
    };
    status: PriceStatus;
    historyDays: number;
    firstObservedAt?: string;
    lastObservedAt?: string;
    computedAt: string;
  }): Promise<VariantPriceSummaryDto> {
    const doc = await this.model
      .findOneAndUpdate(
        {
          variantId: new Types.ObjectId(input.variantId),
          country: input.country,
          currency: input.currency,
          condition: input.condition,
        },
        {
          $set: {
            productId: new Types.ObjectId(input.productId),
            ...(input.currentLowest
              ? {
                  currentLowest: {
                    priceMinor: input.currentLowest.priceMinor,
                    ...(input.currentLowest.totalMinor !== undefined
                      ? { totalMinor: input.currentLowest.totalMinor }
                      : {}),
                    listingId: new Types.ObjectId(
                      input.currentLowest.listingId,
                    ),
                    sellerId: new Types.ObjectId(input.currentLowest.sellerId),
                    observedAt: new Date(input.currentLowest.observedAt),
                  },
                }
              : {}),
            offerCount: input.offerCount,
            inStockOfferCount: input.inStockOfferCount,
            allTime: {
              ...(input.allTime.lowestMinor !== undefined
                ? { lowestMinor: input.allTime.lowestMinor }
                : {}),
              ...(input.allTime.lowestAt
                ? { lowestAt: new Date(input.allTime.lowestAt) }
                : {}),
              ...(input.allTime.highestMinor !== undefined
                ? { highestMinor: input.allTime.highestMinor }
                : {}),
              ...(input.allTime.highestAt
                ? { highestAt: new Date(input.allTime.highestAt) }
                : {}),
            },
            windows: input.windows,
            changePct: input.changePct,
            status: input.status,
            historyDays: input.historyDays,
            ...(input.firstObservedAt
              ? { firstObservedAt: new Date(input.firstObservedAt) }
              : {}),
            ...(input.lastObservedAt
              ? { lastObservedAt: new Date(input.lastObservedAt) }
              : {}),
            computedAt: new Date(input.computedAt),
          },
          ...(input.currentLowest ? {} : { $unset: { currentLowest: 1 } }),
        },
        { upsert: true, returnDocument: 'after' },
      )
      .exec();

    if (!doc) {
      throw new Error('VariantPriceSummary upsert returned no document');
    }
    return mapVariantPriceSummaryToDto(doc);
  }
}
