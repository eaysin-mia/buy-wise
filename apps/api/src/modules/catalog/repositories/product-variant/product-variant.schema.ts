import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { type RecordStatus, RecordStatusSchema } from '@buywise/dtos';
import { type HydratedDocument, Types } from 'mongoose';
import {
  CatalogImageSubdocument,
  ResolvedSpecSubdocument,
} from '../shared.schema.js';

@Schema({ _id: false })
export class VariantOptionSubdocument {
  @Prop({ type: String, required: true })
  key!: string;

  @Prop({ type: String, required: true })
  value!: string;

  @Prop({ type: String, required: true })
  displayValue!: string;
}

@Schema({ collection: 'productVariant', timestamps: true })
export class ProductVariantDocument {
  @Prop({ type: Types.ObjectId, required: true })
  productId!: Types.ObjectId;

  @Prop({ type: String, required: true })
  variantKey!: string;

  @Prop({ type: String, required: true })
  label!: string;

  @Prop({ type: [VariantOptionSubdocument], required: true, default: [] })
  options!: VariantOptionSubdocument[];

  @Prop({ type: Boolean, required: true, default: false })
  isDefault!: boolean;

  @Prop({ type: Boolean, required: true, default: false })
  isBundle!: boolean;

  @Prop({ type: String, required: false })
  bundleNote?: string;

  @Prop({ type: [ResolvedSpecSubdocument], required: true, default: [] })
  specOverrides!: ResolvedSpecSubdocument[];

  @Prop({ type: [CatalogImageSubdocument], required: true, default: [] })
  images!: CatalogImageSubdocument[];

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

export type ProductVariantHydratedDocument =
  HydratedDocument<ProductVariantDocument>;
export const ProductVariantSchema = SchemaFactory.createForClass(
  ProductVariantDocument,
);

ProductVariantSchema.index({ productId: 1, variantKey: 1 }, { unique: true });
ProductVariantSchema.index({ productId: 1, status: 1 });
