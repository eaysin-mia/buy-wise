import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { type Availability, AvailabilitySchema } from '@buywise/dtos';
import { type HydratedDocument, Types } from 'mongoose';

@Schema({ collection: 'priceObservation' })
export class PriceObservationDocument {
  _id: Types.ObjectId;

  @Prop({ type: Types.ObjectId, required: true })
  listingId: Types.ObjectId;

  @Prop({ type: Date, required: true })
  observedAt: Date;

  @Prop({ required: false })
  priceMinor?: number;

  @Prop({ required: false })
  listPriceMinor?: number;

  @Prop({ required: false })
  shippingMinor?: number;

  @Prop({ required: true, type: String, enum: AvailabilitySchema.options })
  availability: Availability;

  @Prop({ required: false })
  taxIncluded?: boolean;

  @Prop({ required: true, uppercase: true })
  currency: string;

  @Prop({ required: true, default: false })
  isOutlier: boolean;

  @Prop({ required: false })
  outlierReason?: string;

  @Prop({ type: Types.ObjectId, required: false })
  runId?: Types.ObjectId;
}

export type PriceObservationHydratedDocument =
  HydratedDocument<PriceObservationDocument>;
export const PriceObservationSchema = SchemaFactory.createForClass(
  PriceObservationDocument,
);

// 12-month TTL (Atlas M0 compatible standard collection)
PriceObservationSchema.index(
  { observedAt: 1 },
  { expireAfterSeconds: 31536000 },
);
PriceObservationSchema.index({ listingId: 1, observedAt: -1 });
