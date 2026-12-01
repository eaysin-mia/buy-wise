import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Availability } from '@buywise/dtos';
import type { PriceObservationDto } from '@buywise/dtos/prices';
import { type ClientSession, type Model, Types } from 'mongoose';
import { mapPriceObservationToDto } from './price-observation.mapper.js';
import {
  PriceObservationDocument,
  type PriceObservationHydratedDocument,
} from './price-observation.schema.js';

@Injectable()
export class PriceObservationRepository {
  constructor(
    @InjectModel(PriceObservationDocument.name)
    private readonly model: Model<PriceObservationHydratedDocument>,
  ) {}

  async findLatestForListing(
    listingId: string,
    session?: ClientSession,
  ): Promise<PriceObservationDto | null> {
    if (!Types.ObjectId.isValid(listingId)) {
      return null;
    }
    const doc = await this.model
      .findOne({ listingId: new Types.ObjectId(listingId) })
      .sort({ observedAt: -1 })
      .session(session ?? null)
      .exec();
    return doc ? mapPriceObservationToDto(doc) : null;
  }

  async create(
    input: {
      listingId: string;
      observedAt: string;
      priceMinor?: number;
      listPriceMinor?: number;
      shippingMinor?: number;
      availability: Availability;
      taxIncluded?: boolean;
      currency: string;
      isOutlier: boolean;
      outlierReason?: string;
      runId?: string;
    },
    session?: ClientSession,
  ): Promise<PriceObservationDto> {
    const [doc] = await this.model.create(
      [
        {
          listingId: new Types.ObjectId(input.listingId),
          observedAt: new Date(input.observedAt),
          priceMinor: input.priceMinor,
          listPriceMinor: input.listPriceMinor,
          shippingMinor: input.shippingMinor,
          availability: input.availability,
          taxIncluded: input.taxIncluded,
          currency: input.currency,
          isOutlier: input.isOutlier,
          outlierReason: input.outlierReason,
          ...(input.runId && Types.ObjectId.isValid(input.runId)
            ? { runId: new Types.ObjectId(input.runId) }
            : {}),
        },
      ],
      { session },
    );
    if (!doc) {
      throw new Error('PriceObservation creation returned no document');
    }
    return mapPriceObservationToDto(doc);
  }
}
