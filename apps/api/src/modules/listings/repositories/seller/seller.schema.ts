import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import {
  type RecordStatus,
  RecordStatusSchema,
  type SellerType,
  SellerTypeSchema,
} from '@buywise/dtos';
import { type HydratedDocument, Types } from 'mongoose';

@Schema({ _id: false })
export class SellerTrustSubdocument {
  @Prop({ required: false })
  rating?: number;

  @Prop({ required: false })
  ratingCount?: number;

  @Prop({ required: false })
  isPlatformVerified?: boolean;

  @Prop({ type: Date, required: false })
  observedAt?: Date;
}

@Schema({ collection: 'seller', timestamps: true })
export class SellerDocument {
  _id: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;

  @Prop({ required: true, trim: true })
  name: string;

  @Prop({ required: true, trim: true })
  normalizedName: string;

  @Prop({ required: true, trim: true })
  slug: string;

  @Prop({ required: true, type: String, enum: SellerTypeSchema.options })
  type: SellerType;

  @Prop({ type: Types.ObjectId, required: true })
  sourceId: Types.ObjectId;

  @Prop({ required: false })
  externalId?: string;

  @Prop({ required: false, lowercase: true })
  domain?: string;

  @Prop({ required: false })
  url?: string;

  @Prop({ type: [String], default: [] })
  countries: string[];

  @Prop({ type: [Types.ObjectId], default: [] })
  authorizedForBrandIds: Types.ObjectId[];

  @Prop({ type: SellerTrustSubdocument, default: () => ({}) })
  trust: SellerTrustSubdocument;

  @Prop({
    required: true,
    type: String,
    enum: RecordStatusSchema.options,
    default: 'ACTIVE',
  })
  status: RecordStatus;

  @Prop({ type: Types.ObjectId, required: false })
  mergedIntoId?: Types.ObjectId;
}

export type SellerHydratedDocument = HydratedDocument<SellerDocument>;
export const SellerSchema = SchemaFactory.createForClass(SellerDocument);

SellerSchema.index(
  { sourceId: 1, externalId: 1 },
  { unique: true, partialFilterExpression: { externalId: { $exists: true } } },
);
SellerSchema.index({ slug: 1 }, { unique: true });
SellerSchema.index({ normalizedName: 1 });
SellerSchema.index({ domain: 1 });
SellerSchema.index({ authorizedForBrandIds: 1 });
