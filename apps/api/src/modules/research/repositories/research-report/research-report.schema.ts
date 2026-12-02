import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import {
  type ClaimKind,
  ClaimKindSchema,
  type ClaimSupport,
  ClaimSupportSchema,
} from '@buywise/dtos';
import {
  type NoticeCode,
  NoticeCodeSchema,
  type ReportBlockDto,
  type ReportSectionKey,
  ReportSectionKeySchema,
  type ReportVerdict,
  ReportVerdictSchema,
} from '@buywise/dtos/research';
import {
  type HydratedDocument,
  Schema as MongooseSchema,
  Types,
} from 'mongoose';
import { ModelInfoSubdocument } from '../research-session/research-session.schema.js';

@Schema({ _id: false })
export class ReportClaimSubdocument {
  @Prop({ required: true })
  text: string;

  @Prop({ required: true, type: String, enum: ClaimSupportSchema.options })
  support: ClaimSupport;

  @Prop({ required: true, type: String, enum: ClaimKindSchema.options })
  claimKind: ClaimKind;

  @Prop({ type: [MongooseSchema.Types.ObjectId], default: [] })
  evidenceIds: Types.ObjectId[];
}

@Schema({ _id: false })
export class ReportSectionSubdocument {
  @Prop({ required: true, type: String, enum: ReportSectionKeySchema.options })
  key: ReportSectionKey;

  @Prop({ required: true })
  title: string;

  @Prop({ required: true })
  body: string;

  @Prop({ type: [ReportClaimSubdocument], default: [] })
  claims: ReportClaimSubdocument[];
}

@Schema({ _id: false })
export class FitItemSubdocument {
  @Prop({ required: true })
  label: string;

  @Prop({ type: [MongooseSchema.Types.ObjectId], default: [] })
  evidenceIds: Types.ObjectId[];
}

@Schema({ _id: false })
export class ProductFitSubdocument {
  @Prop({ type: MongooseSchema.Types.ObjectId, required: true })
  productId: Types.ObjectId;

  @Prop({ type: MongooseSchema.Types.ObjectId, required: true })
  variantId: Types.ObjectId;

  @Prop({ required: false })
  productName?: string;

  @Prop({ required: true })
  rank: number;

  @Prop({ type: [FitItemSubdocument], default: [] })
  passed: FitItemSubdocument[];

  @Prop({ type: [FitItemSubdocument], default: [] })
  tradeoffs: FitItemSubdocument[];
}

@Schema({ _id: false })
export class PriceSnapshotSubdocument {
  @Prop({ type: MongooseSchema.Types.ObjectId, required: true })
  variantId: Types.ObjectId;

  @Prop({ type: MongooseSchema.Types.ObjectId, required: true })
  listingId: Types.ObjectId;

  @Prop({ type: MongooseSchema.Types.ObjectId, required: true })
  sellerId: Types.ObjectId;

  @Prop({ required: false })
  sellerName?: string;

  @Prop({ required: true })
  priceMinor: number;

  @Prop({ required: true })
  currency: string;

  @Prop({ type: Date, required: true })
  observedAt: Date;
}

@Schema({ _id: false })
export class ReportNoticeSubdocument {
  @Prop({ required: true, type: String, enum: NoticeCodeSchema.options })
  code: NoticeCode;

  @Prop({ required: false })
  message?: string;
}

@Schema({ collection: 'researchReport', timestamps: true })
export class ResearchReportDocument {
  _id: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;

  @Prop({ type: MongooseSchema.Types.ObjectId, required: true })
  sessionId: Types.ObjectId;

  @Prop({ required: true })
  userId: string;

  @Prop({ required: true, default: 1 })
  schemaVersion: number;

  @Prop({ required: true, type: String, enum: ReportVerdictSchema.options })
  verdict: ReportVerdict;

  @Prop({ type: [MongooseSchema.Types.Mixed], default: [] })
  blocks: ReportBlockDto[];

  @Prop({ type: [ReportNoticeSubdocument], default: [] })
  notices: ReportNoticeSubdocument[];

  @Prop({ type: [ReportSectionSubdocument], default: [] })
  sections: ReportSectionSubdocument[];

  @Prop({ type: [ProductFitSubdocument], default: [] })
  fit: ProductFitSubdocument[];

  @Prop({ type: [PriceSnapshotSubdocument], default: [] })
  priceSnapshot: PriceSnapshotSubdocument[];

  @Prop({ type: Date, required: true })
  dataSnapshotAt: Date;

  @Prop({ type: Date, required: true })
  staleAfter: Date;

  @Prop({ type: ModelInfoSubdocument, required: true })
  modelInfo: ModelInfoSubdocument;
}

export type ResearchReportHydratedDocument =
  HydratedDocument<ResearchReportDocument>;
export const ResearchReportSchema = SchemaFactory.createForClass(
  ResearchReportDocument,
);

ResearchReportSchema.index({ sessionId: 1 }, { unique: true });
ResearchReportSchema.index({ userId: 1, createdAt: -1 });
