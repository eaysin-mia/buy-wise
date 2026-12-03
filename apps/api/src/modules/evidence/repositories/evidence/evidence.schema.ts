import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import {
  type ClaimKind,
  ClaimKindSchema,
  type EvidenceStatus,
  EvidenceStatusSchema,
  type EvidenceSubject,
  EvidenceSubjectSchema,
  type ExtractionMethod,
  ExtractionMethodSchema,
  type SourceType,
  SourceTypeSchema,
  type SpecValueType,
  SpecValueTypeSchema,
} from '@buywise/dtos';
import { type HydratedDocument, Types } from 'mongoose';

@Schema({ _id: false })
export class EvidenceValueSubdocument {
  @Prop({ required: true, type: String, enum: SpecValueTypeSchema.options })
  type: SpecValueType;

  @Prop({ required: false })
  number?: number;

  @Prop({ required: false })
  text?: string;

  @Prop({ required: false })
  bool?: boolean;

  @Prop({ required: false })
  min?: number;

  @Prop({ required: false })
  max?: number;

  @Prop({ required: false })
  unit?: string;

  @Prop({ required: true })
  rawText: string;

  @Prop({ required: false })
  normalizedNumber?: number;

  @Prop({ required: false })
  normalizedUnit?: string;
}

@Schema({ _id: false })
export class EvidenceSnapshotSubdocument {
  @Prop({ required: false })
  storageKey?: string;

  @Prop({ required: true })
  contentHash: string;

  @Prop({ required: true })
  fetchedAt: Date;
}

@Schema({ _id: false })
export class EvidenceModelInfoSubdocument {
  @Prop({ required: true })
  provider: string;

  @Prop({ required: true })
  model: string;

  @Prop({ required: false })
  promptVersion?: string;
}

@Schema({ collection: 'evidence', timestamps: true })
export class EvidenceDocument {
  _id: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;

  @Prop({ required: true, type: String, enum: EvidenceSubjectSchema.options })
  subject: EvidenceSubject;

  @Prop({ required: false })
  subjectKey?: string;

  @Prop({ type: Types.ObjectId, required: false })
  productId?: Types.ObjectId;

  @Prop({ type: Types.ObjectId, required: false })
  variantId?: Types.ObjectId;

  @Prop({ type: Types.ObjectId, required: false })
  sellerId?: Types.ObjectId;

  @Prop({ type: Types.ObjectId, required: false })
  listingId?: Types.ObjectId;

  @Prop({ type: Types.ObjectId, required: true })
  sourceId: Types.ObjectId;

  @Prop({ required: true, type: String, enum: SourceTypeSchema.options })
  sourceType: SourceType;

  @Prop({ required: true })
  url: string;

  @Prop({ required: false })
  title?: string;

  @Prop({ required: true, type: String, enum: ClaimKindSchema.options })
  claimKind: ClaimKind;

  @Prop({ required: true })
  claim: string;

  @Prop({ type: EvidenceValueSubdocument, required: false })
  value?: EvidenceValueSubdocument;

  @Prop({ required: false })
  context?: string;

  @Prop({ required: true })
  confidence: number;

  @Prop({
    required: true,
    type: String,
    enum: EvidenceStatusSchema.options,
    default: 'ACTIVE',
  })
  status: EvidenceStatus;

  @Prop({ type: Types.ObjectId, required: false })
  supersededById?: Types.ObjectId;

  @Prop({ required: true })
  observedAt: Date;

  @Prop({ type: EvidenceSnapshotSubdocument, required: false })
  snapshot?: EvidenceSnapshotSubdocument;

  @Prop({ required: true, type: String, enum: ExtractionMethodSchema.options })
  extractedBy: ExtractionMethod;

  @Prop({ type: EvidenceModelInfoSubdocument, required: false })
  modelInfo?: EvidenceModelInfoSubdocument;

  @Prop({ required: true })
  dedupeKey: string;
}

export type EvidenceHydratedDocument = HydratedDocument<EvidenceDocument>;
export const EvidenceSchema = SchemaFactory.createForClass(EvidenceDocument);

EvidenceSchema.index({ dedupeKey: 1 }, { unique: true });
EvidenceSchema.index({ productId: 1, subject: 1, subjectKey: 1, status: 1 });
EvidenceSchema.index({ variantId: 1, subject: 1, subjectKey: 1 });
EvidenceSchema.index({ listingId: 1 });
EvidenceSchema.index({ sourceId: 1, observedAt: -1 });
