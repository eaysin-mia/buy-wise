import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type {
  AlertMode,
  AlertStatus,
  AlertStatusReason,
  AlertType,
  Condition,
  NotificationChannel,
  PriceBasis,
} from '@buywise/dtos';
import { HydratedDocument, Types } from 'mongoose';

@Schema({ collection: 'priceAlert', timestamps: true })
export class PriceAlert {
  @Prop({ type: String, required: true })
  userId: string;

  @Prop({ type: Types.ObjectId, required: true })
  productId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, required: true })
  variantId: Types.ObjectId;

  @Prop({ type: String, required: true })
  country: string;

  @Prop({ type: String, required: true })
  currency: string;

  @Prop({ type: String, required: true })
  type: AlertType;

  @Prop({ type: String, required: true })
  basis: PriceBasis;

  @Prop({ type: Number })
  targetPriceMinor?: number;

  @Prop({ type: Number })
  percentDrop?: number;

  @Prop({ type: Number })
  baselinePriceMinor?: number;

  @Prop({ type: [Types.ObjectId], default: [] })
  sellerIds: Types.ObjectId[];

  @Prop({ type: [String], default: ['NEW'] })
  conditions: Condition[];

  @Prop({ type: String, required: true })
  mode: AlertMode;

  @Prop({ type: Number, required: true, default: 24 })
  cooldownHours: number;

  @Prop({ type: [String], required: true })
  channels: NotificationChannel[];

  @Prop({ type: String, required: true })
  ruleKey: string;

  @Prop({ type: String, required: true, default: 'ACTIVE' })
  status: AlertStatus;

  @Prop({ type: String })
  statusReason?: AlertStatusReason;

  @Prop({ type: Date })
  lastEvaluatedAt?: Date;

  @Prop({ type: Date })
  lastTriggeredAt?: Date;

  @Prop({ type: Number })
  lastTriggeredPriceMinor?: number;

  @Prop({ type: Number, default: 0 })
  triggerCount: number;

  @Prop({ type: Number, default: 0 })
  consecutiveDeliveryFailures: number;

  @Prop({ type: Date })
  expiresAt?: Date;

  @Prop({ type: String })
  idempotencyKey?: string;

  createdAt: Date;
  updatedAt: Date;
}

export type PriceAlertDocument = HydratedDocument<PriceAlert>;
export const PriceAlertSchema = SchemaFactory.createForClass(PriceAlert);

PriceAlertSchema.index({ variantId: 1, country: 1, status: 1 });
PriceAlertSchema.index({ userId: 1, status: 1, createdAt: -1 });
PriceAlertSchema.index(
  { userId: 1, variantId: 1, country: 1, ruleKey: 1 },
  {
    unique: true,
    partialFilterExpression: { status: 'ACTIVE' },
  },
);
PriceAlertSchema.index(
  { expiresAt: 1 },
  {
    partialFilterExpression: { status: 'ACTIVE' },
  },
);
PriceAlertSchema.index(
  { userId: 1, idempotencyKey: 1 },
  {
    unique: true,
    partialFilterExpression: { idempotencyKey: { $exists: true } },
  },
);
