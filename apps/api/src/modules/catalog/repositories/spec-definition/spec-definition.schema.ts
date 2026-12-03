import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import {
  type RecordStatus,
  RecordStatusSchema,
  type SpecDirection,
  SpecDirectionSchema,
  type SpecValueType,
  SpecValueTypeSchema,
  type UnitDimension,
  UnitDimensionSchema,
} from '@buywise/dtos';
import { type HydratedDocument, Types } from 'mongoose';

@Schema({ collection: 'specDefinition', timestamps: true })
export class SpecDefinitionDocument {
  @Prop({ type: String, required: true })
  key!: string;

  @Prop({ type: String, required: true })
  label!: string;

  @Prop({ type: String, required: true })
  group!: string;

  @Prop({ type: Types.ObjectId, required: false, default: null })
  categoryId!: Types.ObjectId | null;

  @Prop({ type: String, required: true, enum: SpecValueTypeSchema.options })
  valueType!: SpecValueType;

  @Prop({
    type: String,
    required: true,
    enum: UnitDimensionSchema.options,
    default: 'NONE',
  })
  unitDimension!: UnitDimension;

  @Prop({ type: String, required: false })
  canonicalUnit?: string;

  @Prop({ type: [String], required: true, default: [] })
  allowedUnits!: string[];

  @Prop({ type: [String], required: false })
  enumValues?: string[];

  @Prop({
    type: String,
    required: true,
    enum: SpecDirectionSchema.options,
    default: 'NEUTRAL',
  })
  direction!: SpecDirection;

  @Prop({ type: Boolean, required: true, default: true })
  isComparable!: boolean;

  @Prop({ type: Boolean, required: true, default: false })
  isFilterable!: boolean;

  @Prop({ type: Number, required: true, default: 0 })
  displayOrder!: number;

  @Prop({ type: String, required: false })
  description?: string;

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

export type SpecDefinitionHydratedDocument =
  HydratedDocument<SpecDefinitionDocument>;
export const SpecDefinitionSchema = SchemaFactory.createForClass(
  SpecDefinitionDocument,
);

SpecDefinitionSchema.index({ categoryId: 1, key: 1 }, { unique: true });
SpecDefinitionSchema.index({ categoryId: 1, displayOrder: 1 });
