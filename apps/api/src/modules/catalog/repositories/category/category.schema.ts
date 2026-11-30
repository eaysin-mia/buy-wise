import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { type RecordStatus, RecordStatusSchema } from '@buywise/dtos';
import { type HydratedDocument, Types } from 'mongoose';

@Schema({ collection: 'category', timestamps: true })
export class CategoryDocument {
  @Prop({ type: String, required: true })
  name!: string;

  @Prop({ type: String, required: true })
  slug!: string;

  @Prop({ type: Types.ObjectId, required: false })
  parentId?: Types.ObjectId;

  @Prop({ type: [Types.ObjectId], required: true, default: [] })
  ancestorIds!: Types.ObjectId[];

  @Prop({ type: Number, required: true, default: 0 })
  depth!: number;

  @Prop({ type: String, required: true })
  path!: string;

  @Prop({ type: Boolean, required: true, default: true })
  isLeaf!: boolean;

  @Prop({ type: [String], required: true, default: [] })
  variantOptionKeys!: string[];

  @Prop({ type: [String], required: true, default: [] })
  defaultComparisonKeys!: string[];

  @Prop({ type: Number, required: true, default: 0 })
  sortOrder!: number;

  @Prop({
    type: String,
    required: true,
    enum: RecordStatusSchema.options,
    default: 'ACTIVE',
  })
  status!: RecordStatus;

  createdAt!: Date;
  updatedAt!: Date;
}

export type CategoryHydratedDocument = HydratedDocument<CategoryDocument>;
export const CategorySchema = SchemaFactory.createForClass(CategoryDocument);

CategorySchema.index({ slug: 1 }, { unique: true });
CategorySchema.index({ parentId: 1 });
CategorySchema.index({ ancestorIds: 1 });
CategorySchema.index({ path: 1 });
