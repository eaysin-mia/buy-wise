import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import {
  type JobStatus,
  JobStatusSchema,
  type JobType,
  JobTypeSchema,
  type RunKind,
  RunKindSchema,
  type RunTrigger,
  RunTriggerSchema,
} from '@buywise/dtos';
import { type HydratedDocument, Types } from 'mongoose';

@Schema({ _id: false })
export class JobPayloadSubdocument {
  @Prop({ required: false })
  sourceId?: string;

  @Prop({ required: false })
  productId?: string;

  @Prop({ required: false })
  variantId?: string;

  @Prop({ required: false })
  listingId?: string;

  @Prop({ required: false })
  researchSessionId?: string;

  @Prop({ required: false })
  url?: string;

  @Prop({ required: false })
  query?: string;

  @Prop({ required: false, type: String, enum: RunTriggerSchema.options })
  trigger?: RunTrigger;

  @Prop({ required: false, type: String, enum: RunKindSchema.options })
  kind?: RunKind;
}

@Schema({ collection: 'job', timestamps: true })
export class JobDocument {
  _id: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;

  @Prop({ required: true, type: String, enum: JobTypeSchema.options })
  type: JobType;

  @Prop({ type: JobPayloadSubdocument, default: () => ({}) })
  payload: JobPayloadSubdocument;

  @Prop({
    required: true,
    type: String,
    enum: JobStatusSchema.options,
    default: 'QUEUED',
  })
  status: JobStatus;

  @Prop({ required: true, default: true })
  isLive: boolean;

  @Prop({ type: Date, required: true })
  runAt: Date;

  @Prop({ required: true, default: 0 })
  attempts: number;

  @Prop({ required: true, default: 5 })
  maxAttempts: number;

  @Prop({ required: false })
  lockedBy?: string;

  @Prop({ type: Date, required: false })
  lockedUntil?: Date;

  @Prop({ required: false })
  dedupeKey?: string;

  @Prop({ required: false })
  lastError?: string;

  @Prop({ type: Date, required: true })
  expiresAt: Date;
}

export type JobHydratedDocument = HydratedDocument<JobDocument>;
export const JobSchema = SchemaFactory.createForClass(JobDocument);

JobSchema.index({ status: 1, runAt: 1 });
JobSchema.index(
  { dedupeKey: 1 },
  {
    unique: true,
    partialFilterExpression: {
      isLive: true,
      dedupeKey: { $exists: true },
    },
  },
);
JobSchema.index(
  { status: 1, lockedUntil: 1 },
  { partialFilterExpression: { status: 'RUNNING' } },
);
JobSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
