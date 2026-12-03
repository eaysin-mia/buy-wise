import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import {
  type AdminAction,
  AdminActionSchema,
  type AuditTargetType,
  AuditTargetTypeSchema,
} from '@buywise/dtos';
import { Schema as MongooseSchema, type HydratedDocument } from 'mongoose';

@Schema({
  collection: 'adminAuditLog',
  timestamps: { createdAt: true, updatedAt: false },
})
export class AdminAuditLogDocument {
  @Prop({ type: String, required: true })
  actorUserId!: string;

  @Prop({ type: String, required: true, enum: AdminActionSchema.options })
  action!: AdminAction;

  @Prop({ type: String, required: true, enum: AuditTargetTypeSchema.options })
  targetType!: AuditTargetType;

  @Prop({ type: String, required: true })
  targetId!: string;

  @Prop({ type: String, required: true })
  summary!: string;

  @Prop({ type: MongooseSchema.Types.Mixed, required: false })
  before?: Record<string, unknown>;

  @Prop({ type: MongooseSchema.Types.Mixed, required: false })
  after?: Record<string, unknown>;

  @Prop({ type: String, required: false })
  ip?: string;

  createdAt!: Date;
}

export type AdminAuditLogHydratedDocument =
  HydratedDocument<AdminAuditLogDocument>;
export const AdminAuditLogSchema = SchemaFactory.createForClass(
  AdminAuditLogDocument,
);

AdminAuditLogSchema.index({ targetType: 1, targetId: 1, createdAt: -1 });
AdminAuditLogSchema.index({ actorUserId: 1, createdAt: -1 });
