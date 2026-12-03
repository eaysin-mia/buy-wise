import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type {
  DeliveryStatus,
  NotificationChannel,
  NotificationType,
} from '@buywise/dtos';
import { HydratedDocument, Types } from 'mongoose';

@Schema({ _id: false })
export class NotificationDataSubdoc {
  @Prop({ type: Types.ObjectId })
  alertId?: Types.ObjectId;

  @Prop({ type: Types.ObjectId })
  productId?: Types.ObjectId;

  @Prop({ type: Types.ObjectId })
  variantId?: Types.ObjectId;

  @Prop({ type: Types.ObjectId })
  listingId?: Types.ObjectId;

  @Prop({ type: Types.ObjectId })
  sellerId?: Types.ObjectId;

  @Prop({ type: Number })
  priceMinor?: number;

  @Prop({ type: String })
  currency?: string;

  @Prop({ type: Types.ObjectId })
  researchSessionId?: Types.ObjectId;
}

@Schema({ _id: false })
export class NotificationDeliverySubdoc {
  @Prop({ type: String, required: true, default: 'PENDING' })
  status: DeliveryStatus;

  @Prop({ type: Number, required: true, default: 0 })
  attempts: number;

  @Prop({ type: Date })
  lastAttemptAt?: Date;

  @Prop({ type: Date })
  sentAt?: Date;

  @Prop({ type: String })
  error?: string;

  @Prop({ type: String })
  providerMessageId?: string;
}

@Schema({
  collection: 'notification',
  timestamps: { createdAt: true, updatedAt: false },
})
export class Notification {
  @Prop({ type: String, required: true })
  userId: string;

  @Prop({ type: String, required: true })
  type: NotificationType;

  @Prop({ type: String, required: true })
  channel: NotificationChannel;

  @Prop({ type: String, required: true, unique: true })
  dedupeKey: string;

  @Prop({ type: String, required: true })
  title: string;

  @Prop({ type: String, required: true })
  body: string;

  @Prop({ type: NotificationDataSubdoc, default: () => ({}) })
  data: NotificationDataSubdoc;

  @Prop({
    type: NotificationDeliverySubdoc,
    default: () => ({ status: 'PENDING', attempts: 0 }),
  })
  delivery: NotificationDeliverySubdoc;

  @Prop({ type: Date })
  readAt?: Date;

  createdAt: Date;

  @Prop({ type: Date, required: true })
  expiresAt: Date;
}

export type NotificationDocument = HydratedDocument<Notification>;
export const NotificationSchema = SchemaFactory.createForClass(Notification);

NotificationSchema.index({ userId: 1, readAt: 1, createdAt: -1 });
NotificationSchema.index(
  { 'delivery.status': 1, createdAt: 1 },
  { partialFilterExpression: { 'delivery.status': 'PENDING' } },
);
NotificationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
