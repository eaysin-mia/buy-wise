import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import {
  type ImportanceLevel,
  ImportanceLevelSchema,
  type IngestionErrorCode,
  IngestionErrorCodeSchema,
} from '@buywise/dtos';
import {
  type FeedbackAction,
  FeedbackActionSchema,
  type QueryInputType,
  QueryInputTypeSchema,
  type RequirementType,
  RequirementTypeSchema,
  type ResearchMode,
  ResearchModeSchema,
  type ResearchStage,
  ResearchStageSchema,
  type ResearchStatus,
  ResearchStatusSchema,
  type StageStatus,
  StageStatusSchema,
} from '@buywise/dtos/research';
import {
  type HydratedDocument,
  Schema as MongooseSchema,
  Types,
} from 'mongoose';

@Schema({ _id: false })
export class ModelInfoSubdocument {
  @Prop({ required: true })
  provider: string;

  @Prop({ required: true })
  model: string;

  @Prop({ required: true })
  promptVersion: string;
}

@Schema({ _id: false })
export class ParsedRequirementSubdocument {
  @Prop({ required: true })
  key: string;

  @Prop({ required: true })
  label: string;

  @Prop({ required: true, type: String, enum: RequirementTypeSchema.options })
  type: RequirementType;

  @Prop({ required: false, type: MongooseSchema.Types.Mixed })
  value?: string | number | boolean;

  @Prop({ required: false })
  unit?: string;
}

@Schema({ _id: false })
export class ParsedPrioritySubdocument {
  @Prop({ required: true })
  attribute: string;

  @Prop({ required: true, type: String, enum: ImportanceLevelSchema.options })
  level: ImportanceLevel;
}

@Schema({ _id: false })
export class ResearchBudgetSubdocument {
  @Prop({ required: false })
  minMinor?: number;

  @Prop({ required: false })
  maxMinor?: number;

  @Prop({ required: true })
  currency: string;
}

@Schema({ _id: false })
export class ResearchIntentSubdocument {
  @Prop({ type: MongooseSchema.Types.ObjectId, required: false })
  categoryId?: Types.ObjectId;

  @Prop({ required: false, type: String })
  categoryText?: string | null;

  @Prop({ type: [MongooseSchema.Types.ObjectId], default: [] })
  brandIds: Types.ObjectId[];

  @Prop({ type: [String], default: [] })
  brandNames: string[];

  @Prop({ type: [MongooseSchema.Types.ObjectId], default: [] })
  productIds: Types.ObjectId[];

  @Prop({ type: [String], default: [] })
  productNames: string[];

  @Prop({ type: [MongooseSchema.Types.ObjectId], default: [] })
  variantIds: Types.ObjectId[];

  @Prop({ type: ResearchBudgetSubdocument, required: false })
  budget?: ResearchBudgetSubdocument;

  @Prop({ required: true })
  country: string;

  @Prop({ type: [String], default: [] })
  usage: string[];

  @Prop({ type: [ParsedRequirementSubdocument], default: [] })
  requirements: ParsedRequirementSubdocument[];

  @Prop({ type: [ParsedPrioritySubdocument], default: [] })
  priorities: ParsedPrioritySubdocument[];

  @Prop({ type: ModelInfoSubdocument, required: true })
  parsedBy: ModelInfoSubdocument;

  @Prop({ required: true })
  parseConfidence: number;
}

@Schema({ _id: false })
export class ClarificationSubdocument {
  @Prop({ required: true })
  key: string;

  @Prop({ required: true })
  question: string;

  @Prop({ type: [String], default: [] })
  options: string[];

  @Prop({ required: false })
  answer?: string;
}

@Schema({ _id: false })
export class ResearchStageErrorSubdocument {
  @Prop({
    required: true,
    type: String,
    enum: IngestionErrorCodeSchema.options,
  })
  code: IngestionErrorCode;

  @Prop({ required: true })
  message: string;
}

@Schema({ _id: false })
export class ResearchStageSubdocument {
  @Prop({ required: true, type: String, enum: ResearchStageSchema.options })
  key: ResearchStage;

  @Prop({ required: true, type: String, enum: StageStatusSchema.options })
  status: StageStatus;

  @Prop({ type: Date, required: false })
  startedAt?: Date;

  @Prop({ type: Date, required: false })
  finishedAt?: Date;

  @Prop({ type: MongooseSchema.Types.Mixed, required: false })
  counts?: Record<string, number>;

  @Prop({ type: ResearchStageErrorSubdocument, required: false })
  error?: ResearchStageErrorSubdocument;
}

@Schema({ _id: false })
export class ResearchFeedbackSubdocument {
  @Prop({ type: MongooseSchema.Types.ObjectId, required: true })
  productId: Types.ObjectId;

  @Prop({ required: true, type: String, enum: FeedbackActionSchema.options })
  action: FeedbackAction;

  @Prop({ type: Date, required: true })
  createdAt: Date;
}

@Schema({ _id: false })
export class ResearchFailureSubdocument {
  @Prop({ required: true })
  code: string;

  @Prop({ required: true })
  message: string;
}

@Schema({ collection: 'researchSession', timestamps: true })
export class ResearchSessionDocument {
  _id: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;

  @Prop({ required: true })
  userId: string;

  @Prop({ required: false })
  idempotencyKey?: string;

  @Prop({ type: [Date], default: [] })
  quotaCharges: Date[];

  @Prop({ required: true, type: String, enum: ResearchModeSchema.options })
  mode: ResearchMode;

  @Prop({ required: true, type: String, enum: QueryInputTypeSchema.options })
  inputType: QueryInputType;

  @Prop({ required: true, maxlength: 2000 })
  rawInput: string;

  @Prop({ required: false, trim: true, maxlength: 200 })
  title?: string;

  @Prop({ required: true, default: false })
  isShared: boolean;

  @Prop({ required: false })
  shareToken?: string;

  @Prop({ type: ResearchIntentSubdocument, required: true })
  intent: ResearchIntentSubdocument;

  @Prop({ required: true, type: String, enum: ResearchStatusSchema.options })
  status: ResearchStatus;

  @Prop({ type: [ClarificationSubdocument], required: false })
  clarifications?: ClarificationSubdocument[];

  @Prop({ type: [ResearchStageSubdocument], default: [] })
  stages: ResearchStageSubdocument[];

  @Prop({ type: [MongooseSchema.Types.ObjectId], default: [] })
  productIds: Types.ObjectId[];

  @Prop({ type: [ResearchFeedbackSubdocument], default: [] })
  feedback: ResearchFeedbackSubdocument[];

  @Prop({ type: MongooseSchema.Types.ObjectId, required: false })
  reportId?: Types.ObjectId;

  @Prop({ type: ResearchFailureSubdocument, required: false })
  failure?: ResearchFailureSubdocument;

  @Prop({ type: Date, required: false })
  startedAt?: Date;

  @Prop({ type: Date, required: false })
  completedAt?: Date;
}

export type ResearchSessionHydratedDocument =
  HydratedDocument<ResearchSessionDocument>;
export const ResearchSessionSchema = SchemaFactory.createForClass(
  ResearchSessionDocument,
);

ResearchSessionSchema.index({ userId: 1, _id: -1 });
ResearchSessionSchema.index(
  { userId: 1, idempotencyKey: 1 },
  {
    unique: true,
    partialFilterExpression: { idempotencyKey: { $exists: true } },
  },
);
ResearchSessionSchema.index(
  { status: 1, updatedAt: 1 },
  {
    partialFilterExpression: { status: 'RUNNING' },
  },
);
ResearchSessionSchema.index({ productIds: 1 });
ResearchSessionSchema.index(
  { shareToken: 1 },
  {
    unique: true,
    partialFilterExpression: { shareToken: { $exists: true } },
  },
);
ResearchSessionSchema.index({ userId: 1, quotaCharges: 1 });
