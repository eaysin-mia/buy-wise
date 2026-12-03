import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import {
  type IngestionErrorCode,
  IngestionErrorCodeSchema,
  type RunKind,
  RunKindSchema,
  type RunStatus,
  RunStatusSchema,
  type RunTrigger,
  RunTriggerSchema,
} from '@buywise/dtos';
import { type HydratedDocument, Types } from 'mongoose';

@Schema({ _id: false })
export class IngestionRunTargetSubdocument {
  @Prop({ type: Types.ObjectId, required: false })
  productId?: Types.ObjectId;

  @Prop({ type: Types.ObjectId, required: false })
  listingId?: Types.ObjectId;

  @Prop({ required: false })
  query?: string;
}

@Schema({ _id: false })
export class IngestionRunCountsSubdocument {
  @Prop({ required: true, default: 0 })
  fetched: number;

  @Prop({ required: true, default: 0 })
  parsed: number;

  @Prop({ required: true, default: 0 })
  created: number;

  @Prop({ required: true, default: 0 })
  updated: number;

  @Prop({ required: true, default: 0 })
  unchanged: number;

  @Prop({ required: true, default: 0 })
  rejected: number;

  @Prop({ required: true, default: 0 })
  failed: number;
}

@Schema({ _id: false })
export class IngestionErrorSubdocument {
  @Prop({
    required: true,
    type: String,
    enum: IngestionErrorCodeSchema.options,
  })
  code: IngestionErrorCode;

  @Prop({ required: true })
  message: string;

  @Prop({ required: false })
  url?: string;
}

@Schema({
  collection: 'ingestionRun',
  timestamps: { createdAt: true, updatedAt: false },
  suppressReservedKeysWarning: true,
})
export class IngestionRunDocument {
  _id: Types.ObjectId;
  createdAt: Date;

  @Prop({ type: Types.ObjectId, required: true })
  sourceId: Types.ObjectId;

  @Prop({ required: true, type: String, enum: RunKindSchema.options })
  kind: RunKind;

  @Prop({ required: true, type: String, enum: RunTriggerSchema.options })
  trigger: RunTrigger;

  @Prop({ type: IngestionRunTargetSubdocument, default: () => ({}) })
  target: IngestionRunTargetSubdocument;

  @Prop({ required: true, type: String, enum: RunStatusSchema.options })
  status: RunStatus;

  @Prop({ type: IngestionRunCountsSubdocument, default: () => ({}) })
  counts: IngestionRunCountsSubdocument;

  @Prop({ type: [IngestionErrorSubdocument], default: [] })
  errors: IngestionErrorSubdocument[];

  @Prop({ required: false })
  durationMs?: number;

  @Prop({ required: false })
  startedAt?: Date;

  @Prop({ required: false })
  finishedAt?: Date;

  @Prop({ required: true })
  expiresAt: Date;
}

export type IngestionRunHydratedDocument =
  HydratedDocument<IngestionRunDocument>;
export const IngestionRunSchema =
  SchemaFactory.createForClass(IngestionRunDocument);

IngestionRunSchema.index({ sourceId: 1, createdAt: -1 });
IngestionRunSchema.index({ status: 1, createdAt: -1 });
IngestionRunSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
