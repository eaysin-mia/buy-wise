import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import {
  type ImageRights,
  ImageRightsSchema,
  type IngestionMethod,
  IngestionMethodSchema,
  type SourceCapability,
  type SourceMonetization,
  SourceMonetizationSchema,
  type SourceStatus,
  SourceStatusSchema,
  type SourceType,
  SourceTypeSchema,
} from '@buywise/dtos';
import { type HydratedDocument, Types } from 'mongoose';

@Schema({ _id: false })
export class SourcePolicySubdocument {
  @Prop({ required: true, default: true })
  respectsRobotsTxt: boolean;

  @Prop({ required: true, default: 30 })
  rateLimitPerMinute: number;

  @Prop({ required: false })
  termsUrl?: string;

  @Prop({ required: true, default: false })
  storeFullText: boolean;

  @Prop({ required: true, default: 500 })
  maxExcerptChars: number;

  @Prop({
    required: true,
    type: String,
    enum: ImageRightsSchema.options,
    default: 'LINK_ONLY',
  })
  imageRights: ImageRights;
}

@Schema({ _id: false })
export class SourceAffiliateSubdocument {
  @Prop({ required: true, default: false })
  enabled: boolean;

  @Prop({ required: false })
  programId?: string;

  @Prop({ required: false })
  linkTemplate?: string;

  @Prop({ required: false })
  disclosureText?: string;
}

@Schema({ _id: false })
export class SourceHealthSubdocument {
  @Prop({ required: true, default: 0 })
  consecutiveFailures: number;

  @Prop({ required: false })
  lastSuccessAt?: Date;

  @Prop({ required: false })
  lastFailureAt?: Date;

  @Prop({ required: false })
  lastError?: string;
}

@Schema({ collection: 'source', timestamps: true })
export class SourceDocument {
  _id: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;

  @Prop({ required: true, trim: true })
  key: string;

  @Prop({ required: true, trim: true })
  name: string;

  @Prop({ required: true, type: String, enum: SourceTypeSchema.options })
  type: SourceType;

  @Prop({ required: true, trim: true, lowercase: true })
  domain: string;

  @Prop({ required: true, trim: true })
  baseUrl: string;

  @Prop({ type: [String], default: [] })
  countries: string[];

  @Prop({ required: true, type: String, enum: IngestionMethodSchema.options })
  ingestion: IngestionMethod;

  @Prop({ required: true, trim: true })
  adapterKey: string;

  @Prop({ type: [String], default: [] })
  capabilities: SourceCapability[];

  @Prop({ type: Object, default: {} })
  trust: Record<string, number>;

  @Prop({ type: SourcePolicySubdocument, default: () => ({}) })
  policy: SourcePolicySubdocument;

  @Prop({ type: SourceAffiliateSubdocument, default: () => ({}) })
  affiliate: SourceAffiliateSubdocument;

  @Prop({
    required: true,
    type: String,
    enum: SourceMonetizationSchema.options,
    default: 'UNKNOWN',
  })
  monetization: SourceMonetization;

  @Prop({ type: SourceHealthSubdocument, default: () => ({}) })
  health: SourceHealthSubdocument;

  @Prop({
    required: true,
    type: String,
    enum: SourceStatusSchema.options,
    default: 'ACTIVE',
  })
  status: SourceStatus;
}

export type SourceHydratedDocument = HydratedDocument<SourceDocument>;
export const SourceSchema = SchemaFactory.createForClass(SourceDocument);

SourceSchema.index({ key: 1 }, { unique: true });
SourceSchema.index({ type: 1, status: 1 });
SourceSchema.index({ countries: 1 });
