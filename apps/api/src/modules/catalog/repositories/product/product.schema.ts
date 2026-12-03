import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import {
  type DatePrecision,
  DatePrecisionSchema,
  type LifecycleStage,
  LifecycleStageSchema,
  type ProductOrigin,
  ProductOriginSchema,
  type RecordStatus,
  RecordStatusSchema,
  type RefreshState,
  RefreshStateSchema,
} from '@buywise/dtos';
import { type HydratedDocument, Types } from 'mongoose';
import {
  CatalogImageSubdocument,
  ResolvedSpecSubdocument,
} from '../shared.schema.js';

@Schema({ _id: false })
export class ProductGenerationSubdocument {
  @Prop({ type: String, required: false })
  label?: string;

  @Prop({ type: Number, required: false })
  number?: number;
}

@Schema({ _id: false })
export class ProductLifecycleSubdocument {
  @Prop({
    type: String,
    required: true,
    enum: LifecycleStageSchema.options,
    default: 'CURRENT',
  })
  stage!: LifecycleStage;

  @Prop({ type: Date, required: false })
  releasedAt?: Date;

  @Prop({ type: String, required: false, enum: DatePrecisionSchema.options })
  releasedAtPrecision?: DatePrecision;

  @Prop({ type: Date, required: false })
  discontinuedAt?: Date;
}

@Schema({ _id: false })
export class ProductFreshnessSubdocument {
  @Prop({ type: Date, required: false })
  specsAt?: Date;

  @Prop({ type: Date, required: false })
  listingsAt?: Date;

  @Prop({ type: Date, required: false })
  reviewsAt?: Date;

  @Prop({ type: Date, required: false })
  communityAt?: Date;

  @Prop({ type: Date, required: false })
  alternativesAt?: Date;

  @Prop({ type: Date, required: false })
  insightAt?: Date;
}

@Schema({ _id: false })
export class ProductRefreshSubdocument {
  @Prop({
    type: String,
    required: true,
    enum: RefreshStateSchema.options,
    default: 'IDLE',
  })
  state!: RefreshState;

  @Prop({ type: Date, required: false })
  lockedUntil?: Date;

  @Prop({ type: Date, required: false })
  lastRequestedAt?: Date;

  @Prop({ type: Date, required: false })
  lastCompletedAt?: Date;

  @Prop({ type: String, required: false })
  lastError?: string;
}

@Schema({ collection: 'product', timestamps: true })
export class ProductDocument {
  @Prop({ type: Types.ObjectId, required: true })
  brandId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, required: true })
  categoryId!: Types.ObjectId;

  @Prop({ type: String, required: true })
  name!: string;

  @Prop({ type: String, required: true })
  normalizedName!: string;

  @Prop({ type: String, required: true })
  slug!: string;

  @Prop({ type: [String], required: true, default: [] })
  aliases!: string[];

  @Prop({ type: String, required: true })
  searchText!: string;

  @Prop({ type: String, required: false })
  modelNumber?: string;

  @Prop({ type: String, required: false })
  seriesName?: string;

  @Prop({ type: ProductGenerationSubdocument, required: false })
  generation?: ProductGenerationSubdocument;

  @Prop({ type: String, required: false })
  description?: string;

  @Prop({
    type: ProductLifecycleSubdocument,
    required: true,
    default: () => ({ stage: 'CURRENT' }),
  })
  lifecycle!: ProductLifecycleSubdocument;

  @Prop({ type: String, required: false })
  officialUrl?: string;

  @Prop({ type: [CatalogImageSubdocument], required: true, default: [] })
  images!: CatalogImageSubdocument[];

  @Prop({ type: [ResolvedSpecSubdocument], required: true, default: [] })
  specs!: ResolvedSpecSubdocument[];

  @Prop({ type: Types.ObjectId, required: true })
  defaultVariantId!: Types.ObjectId;

  @Prop({ type: Number, required: true, default: 1 })
  variantCount!: number;

  @Prop({
    type: ProductFreshnessSubdocument,
    required: true,
    default: () => ({}),
  })
  freshness!: ProductFreshnessSubdocument;

  @Prop({
    type: ProductRefreshSubdocument,
    required: true,
    default: () => ({ state: 'IDLE' }),
  })
  refresh!: ProductRefreshSubdocument;

  @Prop({
    type: String,
    required: true,
    enum: ProductOriginSchema.options,
    default: 'ADMIN',
  })
  origin!: ProductOrigin;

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

export type ProductHydratedDocument = HydratedDocument<ProductDocument>;
export const ProductSchema = SchemaFactory.createForClass(ProductDocument);

ProductSchema.index({ slug: 1 }, { unique: true });
ProductSchema.index({ brandId: 1, normalizedName: 1 });
ProductSchema.index({ categoryId: 1, status: 1 });
ProductSchema.index({ searchText: 'text' });
ProductSchema.index({ 'specs.key': 1, 'specs.valueNumber': 1 });
ProductSchema.index({ status: 1, 'refresh.state': 1 });
