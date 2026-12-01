import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Condition } from '@buywise/dtos';
import type { PriceDailyDto } from '@buywise/dtos/prices';
import { type FilterQuery, type Model, Types } from 'mongoose';
import { mapPriceDailyToDto } from './price-daily.mapper.js';
import {
  PriceDailyDocument,
  type PriceDailyHydratedDocument,
} from './price-daily.schema.js';

@Injectable()
export class PriceDailyRepository {
  constructor(
    @InjectModel(PriceDailyDocument.name)
    private readonly model: Model<PriceDailyHydratedDocument>,
  ) {}

  async upsertDaily(input: {
    variantId: string;
    country: string;
    currency: string;
    condition: Condition;
    date: string;
    minPriceMinor: number;
    maxPriceMinor: number;
    medianPriceMinor: number;
    avgPriceMinor: number;
    minTotalMinor?: number;
    offerCount: number;
    inStockOfferCount: number;
    lowestListingId: string;
    lowestSellerId: string;
    observationCount: number;
    computedAt: string;
  }): Promise<PriceDailyDto> {
    const doc = await this.model
      .findOneAndUpdate(
        {
          variantId: new Types.ObjectId(input.variantId),
          country: input.country,
          currency: input.currency,
          condition: input.condition,
          date: new Date(input.date),
        },
        {
          $set: {
            minPriceMinor: input.minPriceMinor,
            maxPriceMinor: input.maxPriceMinor,
            medianPriceMinor: input.medianPriceMinor,
            avgPriceMinor: input.avgPriceMinor,
            ...(input.minTotalMinor !== undefined
              ? { minTotalMinor: input.minTotalMinor }
              : {}),
            offerCount: input.offerCount,
            inStockOfferCount: input.inStockOfferCount,
            lowestListingId: new Types.ObjectId(input.lowestListingId),
            lowestSellerId: new Types.ObjectId(input.lowestSellerId),
            observationCount: input.observationCount,
            computedAt: new Date(input.computedAt),
          },
        },
        { upsert: true, returnDocument: 'after' },
      )
      .exec();

    if (!doc) {
      throw new Error('PriceDaily upsert returned no document');
    }
    return mapPriceDailyToDto(doc);
  }

  async findSeries(input: {
    variantId: string;
    country: string;
    currency: string;
    condition: Condition;
    fromDate?: string;
  }): Promise<PriceDailyDto[]> {
    const filter: FilterQuery<PriceDailyHydratedDocument> = {
      variantId: new Types.ObjectId(input.variantId),
      country: input.country,
      currency: input.currency,
      condition: input.condition,
    };
    if (input.fromDate) {
      filter.date = { $gte: new Date(input.fromDate) };
    }
    const docs = await this.model.find(filter).sort({ date: 1 }).exec();
    return docs.map(mapPriceDailyToDto);
  }
}
