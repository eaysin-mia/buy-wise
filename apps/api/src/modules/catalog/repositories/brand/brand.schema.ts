import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { type RecordStatus, RecordStatusSchema } from '@buywise/dtos';
import { type HydratedDocument, Types } from 'mongoose';
import { CatalogImageSubdocument } from '../shared.schema.js';

@Schema({ collection: 'brand', timestamps: true })
export class BrandDocument {
  @Prop({ type: String, required: true })
  name!: string;

  @Prop({ type: String, required: true })
  normalizedName!: string;

  @Prop({ type: String, required: true })
  slug!: string;

  @Prop({ type: [String], required: true, default: [] })
  aliases!: string[];

  @Prop({ type: String, required: false })
  websiteUrl?: string;

  @Prop({ type: CatalogImageSubdocument, required: false })
  logo?: CatalogImageSubdocument;

  @Prop({
    type: String,
    required: true,
    enum: RecordStatusSchema.options,
    default: 'ACTIVE',
  })
  status!: RecordStatus;

  @Prop({ type: Types.ObjectId, required: false })
  mergedIntoId?: Types.ObjectId;

  createdAt!: Date;
  updatedAt!: Date;
}

export type BrandHydratedDocument = HydratedDocument<BrandDocument>;
export const BrandSchema = SchemaFactory.createForClass(BrandDocument);

BrandSchema.index({ slug: 1 }, { unique: true });
BrandSchema.index({ normalizedName: 1 });
BrandSchema.index({ aliases: 1 });
