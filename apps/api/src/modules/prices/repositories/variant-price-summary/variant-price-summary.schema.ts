import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import {
  type Condition,
  ConditionSchema,
  type PriceStatus,
  PriceStatusSchema,
} from '@buywise/dtos';
import { type HydratedDocument, Types } from 'mongoose';

@Schema({ _id: false })
export class PriceWindowStatsSubdocument {
  @Prop({ required: true })
  minMinor: number;

  @Prop({ required: true })
  maxMinor: number;

  @Prop({ required: true })
  avgMinor: number;

  @Prop({ required: true })
  medianMinor: number;

  @Prop({ required: true })
  daysWithData: number;
}

@Schema({ _id: false })
export class CurrentLowestSubdocument {
  @Prop({ required: true })
  priceMinor: number;

  @Prop({ required: false })
  totalMinor?: number;

  @Prop({ type: Types.ObjectId, required: true })
  listingId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, required: true })
  sellerId: Types.ObjectId;

  @Prop({ type: Date, required: true })
  observedAt: Date;
}

@Schema({ _id: false })
export class AllTimeStatsSubdocument {
  @Prop({ required: false })
  lowestMinor?: number;

  @Prop({ type: Date, required: false })
  lowestAt?: Date;

  @Prop({ required: false })
  highestMinor?: number;

  @Prop({ type: Date, required: false })
  highestAt?: Date;
}

@Schema({ _id: false })
export class WindowsStatsSubdocument {
  @Prop({ type: PriceWindowStatsSubdocument, required: false })
  d30?: PriceWindowStatsSubdocument;

  @Prop({ type: PriceWindowStatsSubdocument, required: false })
  d90?: PriceWindowStatsSubdocument;

  @Prop({ type: PriceWindowStatsSubdocument, required: false })
  d365?: PriceWindowStatsSubdocument;
}

@Schema({ _id: false })
export class ChangePctSubdocument {
  @Prop({ required: false })
  d7?: number;

  @Prop({ required: false })
  d30?: number;

  @Prop({ required: false })
  d90?: number;
}

@Schema({ collection: 'variantPriceSummary' })
export class VariantPriceSummaryDocument {
  _id: Types.ObjectId;

  @Prop({ type: Types.ObjectId, required: true })
  variantId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, required: true })
  productId: Types.ObjectId;

  @Prop({ required: true, uppercase: true })
  country: string;

  @Prop({ required: true, uppercase: true })
  currency: string;

  @Prop({ required: true, type: String, enum: ConditionSchema.options })
  condition: Condition;

  @Prop({ type: CurrentLowestSubdocument, required: false })
  currentLowest?: CurrentLowestSubdocument;

  @Prop({ required: true, default: 0 })
  offerCount: number;

  @Prop({ required: true, default: 0 })
  inStockOfferCount: number;

  @Prop({ type: AllTimeStatsSubdocument, default: () => ({}) })
  allTime: AllTimeStatsSubdocument;

  @Prop({ type: WindowsStatsSubdocument, default: () => ({}) })
  windows: WindowsStatsSubdocument;

  @Prop({ type: ChangePctSubdocument, default: () => ({}) })
  changePct: ChangePctSubdocument;

  @Prop({
    required: true,
    type: String,
    enum: PriceStatusSchema.options,
    default: 'INSUFFICIENT_DATA',
  })
  status: PriceStatus;

  @Prop({ required: true, default: 0 })
  historyDays: number;

  @Prop({ type: Date, required: false })
  firstObservedAt?: Date;

  @Prop({ type: Date, required: false })
  lastObservedAt?: Date;

  @Prop({ type: Date, required: true })
  computedAt: Date;
}

export type VariantPriceSummaryHydratedDocument =
  HydratedDocument<VariantPriceSummaryDocument>;
export const VariantPriceSummarySchema = SchemaFactory.createForClass(
  VariantPriceSummaryDocument,
);

VariantPriceSummarySchema.index(
  { variantId: 1, country: 1, currency: 1, condition: 1 },
  { unique: true },
);
VariantPriceSummarySchema.index({ productId: 1, country: 1 });
