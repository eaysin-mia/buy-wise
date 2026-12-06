import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import {
  type ActionProposalDto,
  type MessageRole,
  MessageRoleSchema,
} from '@buywise/dtos/research';
import {
  type HydratedDocument,
  Schema as MongooseSchema,
  Types,
} from 'mongoose';
import { ModelInfoSubdocument } from '../research-session/research-session.schema.js';

@Schema({
  collection: 'researchMessage',
  timestamps: { createdAt: true, updatedAt: false },
})
export class ResearchMessageDocument {
  _id: Types.ObjectId;
  createdAt: Date;

  @Prop({ type: MongooseSchema.Types.ObjectId, required: true })
  sessionId: Types.ObjectId;

  @Prop({ required: true })
  userId: string;

  @Prop({ required: true, type: String, enum: MessageRoleSchema.options })
  role: MessageRole;

  @Prop({ required: true, maxlength: 4000 })
  content: string;

  @Prop({ type: [MongooseSchema.Types.ObjectId], default: [] })
  evidenceIds: Types.ObjectId[];

  @Prop({ type: ModelInfoSubdocument, required: false })
  modelInfo?: ModelInfoSubdocument;

  @Prop({ type: MongooseSchema.Types.Mixed, required: false })
  actionProposal?: ActionProposalDto;

  @Prop({ type: String, required: false })
  actionIdempotencyKey?: string;
}

export type ResearchMessageHydratedDocument =
  HydratedDocument<ResearchMessageDocument>;
export const ResearchMessageSchema = SchemaFactory.createForClass(
  ResearchMessageDocument,
);

ResearchMessageSchema.index({ sessionId: 1, _id: 1 });
ResearchMessageSchema.index({ userId: 1 });
ResearchMessageSchema.index({
  userId: 1,
  sessionId: 1,
  actionIdempotencyKey: 1,
});
