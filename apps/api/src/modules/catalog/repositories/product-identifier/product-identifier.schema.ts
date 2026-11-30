import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import {
  type IdentifierFormat,
  IdentifierFormatSchema,
  type IdentifierType,
  IdentifierTypeSchema,
} from '@buywise/dtos';
import { type HydratedDocument, Types } from 'mongoose';

@Schema({
  collection: 'productIdentifier',
  timestamps: { createdAt: true, updatedAt: false },
})
export class ProductIdentifierDocument {
  @Prop({ type: String, required: true, enum: IdentifierTypeSchema.options })
  type!: IdentifierType;

  @Prop({ type: String, required: true })
  value!: string;

  @Prop({ type: String, required: true })
  scopeKey!: string;

  @Prop({ type: Types.ObjectId, required: true })
  productId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, required: false })
  variantId?: Types.ObjectId;

  @Prop({ type: String, required: false, enum: IdentifierFormatSchema.options })
  originalFormat?: IdentifierFormat;

  @Prop({ type: Types.ObjectId, required: false })
  sourceId?: Types.ObjectId;

  @Prop({ type: Types.ObjectId, required: false })
  evidenceId?: Types.ObjectId;

  createdAt!: Date;
}

export type ProductIdentifierHydratedDocument =
  HydratedDocument<ProductIdentifierDocument>;
export const ProductIdentifierSchema = SchemaFactory.createForClass(
  ProductIdentifierDocument,
);

ProductIdentifierSchema.index(
  { type: 1, value: 1, scopeKey: 1 },
  { unique: true },
);
ProductIdentifierSchema.index({ productId: 1 });
ProductIdentifierSchema.index({ variantId: 1 });
