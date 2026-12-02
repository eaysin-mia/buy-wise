import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import {
  type Availability,
  AvailabilitySchema,
  type Condition,
  ConditionSchema,
  type FlagSeverity,
  FlagSeveritySchema,
  type ImportChannel,
  ImportChannelSchema,
  type ListingFlag,
  ListingFlagSchema,
  type ListingStatus,
  ListingStatusSchema,
  type MatchMethod,
  MatchMethodSchema,
  type MatchResult,
  MatchResultSchema,
  type MatchState,
  MatchStateSchema,
  type WarrantyProvider,
  WarrantyProviderSchema,
} from '@buywise/dtos';
import { type HydratedDocument, Types } from 'mongoose';

@Schema({ _id: false })
export class ListingMatchSubdocument {
  @Prop({ required: true, type: String, enum: MatchResultSchema.options })
  result: MatchResult;

  @Prop({ required: true, type: String, enum: MatchStateSchema.options })
  state: MatchState;

  @Prop({ required: true, type: String, enum: MatchMethodSchema.options })
  method: MatchMethod;

  @Prop({ required: true })
  confidence: number;

  @Prop({ type: [String], default: [] })
  reasons: string[];

  @Prop({ type: [Types.ObjectId], required: false })
  candidateVariantIds?: Types.ObjectId[];

  @Prop({ required: false })
  decidedBy?: string;

  @Prop({ type: Date, required: false })
  decidedAt?: Date;
}

@Schema({ _id: false })
export class ListingCurrentSubdocument {
  @Prop({ required: false })
  priceMinor?: number;

  @Prop({ required: false })
  listPriceMinor?: number;

  @Prop({ required: false })
  shippingMinor?: number;

  @Prop({ required: false })
  estimatedTotalMinor?: number;

  @Prop({ required: false })
  taxIncluded?: boolean;

  @Prop({ required: true, type: String, enum: AvailabilitySchema.options })
  availability: Availability;

  @Prop({ type: Date, required: true })
  lastChangedAt: Date;

  @Prop({ required: false })
  capturedAtKnown?: boolean;

  @Prop({ type: Date, required: false })
  statedUpdatedAt?: Date;
}

@Schema({ _id: false })
export class ListingWarrantySubdocument {
  @Prop({ required: true, type: String, enum: WarrantyProviderSchema.options })
  provider: WarrantyProvider;

  @Prop({ required: false })
  months?: number;

  @Prop({ required: false })
  notes?: string;
}

@Schema({ _id: false })
export class ListingReturnPolicySubdocument {
  @Prop({ required: false })
  returnable?: boolean;

  @Prop({ required: false })
  windowDays?: number;

  @Prop({ required: false })
  notes?: string;
}

@Schema({ _id: false })
export class ListingFlagSubdocument {
  @Prop({ required: true, type: String, enum: ListingFlagSchema.options })
  code: ListingFlag;

  @Prop({ required: true, type: String, enum: FlagSeveritySchema.options })
  severity: FlagSeverity;

  @Prop({ required: false })
  detail?: string;

  @Prop({ type: Date, required: true })
  detectedAt: Date;

  @Prop({ type: Types.ObjectId, required: false })
  evidenceId?: Types.ObjectId;
}

@Schema({ collection: 'listing', timestamps: true })
export class ListingDocument {
  _id: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;

  @Prop({ required: true })
  listingKey: string;

  @Prop({ type: Types.ObjectId, required: true })
  sourceId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, required: true })
  sellerId: Types.ObjectId;

  @Prop({ required: false })
  externalId?: string;

  @Prop({ required: true })
  url: string;

  @Prop({ required: true })
  canonicalUrl: string;

  @Prop({ required: false })
  outboundUrl?: string;

  @Prop({ required: true, default: false })
  isAffiliate: boolean;

  @Prop({ required: true })
  title: string;

  @Prop({ type: Object, required: false })
  rawAttributes?: Record<string, string>;

  @Prop({ type: Types.ObjectId, required: false })
  productId?: Types.ObjectId;

  @Prop({ type: Types.ObjectId, required: false })
  variantId?: Types.ObjectId;

  @Prop({ type: ListingMatchSubdocument, required: true })
  match: ListingMatchSubdocument;

  @Prop({ required: true, type: String, enum: ConditionSchema.options })
  condition: Condition;

  @Prop({ required: false, type: String, enum: ImportChannelSchema.options })
  channel?: ImportChannel;

  @Prop({ required: true, uppercase: true })
  country: string;

  @Prop({ required: true, uppercase: true })
  currency: string;

  @Prop({ type: ListingCurrentSubdocument, required: true })
  current: ListingCurrentSubdocument;

  @Prop({ type: ListingWarrantySubdocument, required: false })
  warranty?: ListingWarrantySubdocument;

  @Prop({ type: ListingReturnPolicySubdocument, required: false })
  returnPolicy?: ListingReturnPolicySubdocument;

  @Prop({ type: [ListingFlagSubdocument], default: [] })
  flags: ListingFlagSubdocument[];

  @Prop({
    required: true,
    type: String,
    enum: ListingStatusSchema.options,
    default: 'ACTIVE',
  })
  status: ListingStatus;

  @Prop({ type: Date, required: true })
  firstSeenAt: Date;

  @Prop({ type: Date, required: true })
  lastCheckedAt: Date;

  @Prop({ type: Date, required: true })
  lastSeenAt: Date;

  @Prop({ type: Date, required: true })
  nextCheckAt: Date;

  @Prop({ required: true, default: 0 })
  failCount: number;
}

export type ListingHydratedDocument = HydratedDocument<ListingDocument>;
export const ListingSchema = SchemaFactory.createForClass(ListingDocument);

ListingSchema.index({ listingKey: 1 }, { unique: true });
ListingSchema.index({
  variantId: 1,
  country: 1,
  status: 1,
  'current.priceMinor': 1,
});
ListingSchema.index({
  productId: 1,
  country: 1,
  condition: 1,
  status: 1,
  'current.priceMinor': 1,
});
ListingSchema.index({ productId: 1, country: 1, status: 1 });
ListingSchema.index({ status: 1, nextCheckAt: 1 });
ListingSchema.index(
  { 'match.state': 1, updatedAt: -1 },
  { partialFilterExpression: { 'match.state': 'NEEDS_REVIEW' } },
);
ListingSchema.index({ sellerId: 1 });
ListingSchema.index({ canonicalUrl: 1 });
