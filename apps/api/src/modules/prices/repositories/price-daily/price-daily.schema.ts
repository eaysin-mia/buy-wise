import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { type Condition, ConditionSchema } from '@buywise/dtos';
import { type HydratedDocument, Types } from 'mongoose';

@Schema({ collection: 'priceDaily' })
export class PriceDailyDocument {
  _id: Types.ObjectId;

  @Prop({ type: Types.ObjectId, required: true })
  variantId: Types.ObjectId;

  @Prop({ required: true, uppercase: true })
  country: string;

  @Prop({ required: true, uppercase: true })
  currency: string;

  @Prop({ required: true, type: String, enum: ConditionSchema.options })
  condition: Condition;

  @Prop({ type: Date, required: true })
  date: Date;

  @Prop({ required: true })
  minPriceMinor: number;

  @Prop({ required: true })
  maxPriceMinor: number;

  @Prop({ required: true })
  medianPriceMinor: number;

  @Prop({ required: true })
  avgPriceMinor: number;

  @Prop({ required: false })
  minTotalMinor?: number;

  @Prop({ required: true })
  offerCount: number;

  @Prop({ required: true })
  inStockOfferCount: number;

  @Prop({ type: Types.ObjectId, required: true })
  lowestListingId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, required: true })
  lowestSellerId: Types.ObjectId;

  @Prop({ required: true })
  observationCount: number;

  @Prop({ type: Date, required: true })
  computedAt: Date;
}

export type PriceDailyHydratedDocument = HydratedDocument<PriceDailyDocument>;
export const PriceDailySchema =
  SchemaFactory.createForClass(PriceDailyDocument);

PriceDailySchema.index(
  { variantId: 1, country: 1, currency: 1, condition: 1, date: 1 },
  { unique: true },
);
