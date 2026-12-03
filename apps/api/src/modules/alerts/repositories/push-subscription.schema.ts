import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type { HydratedDocument } from 'mongoose';

@Schema({ _id: false })
export class PushSubscriptionKeys {
  @Prop({ type: String, required: true })
  p256dh!: string;

  @Prop({ type: String, required: true })
  auth!: string;
}

const PushSubscriptionKeysSchema =
  SchemaFactory.createForClass(PushSubscriptionKeys);

@Schema({ collection: 'pushSubscription', timestamps: true })
export class PushSubscription {
  @Prop({ type: String, required: true, index: true })
  userId!: string;

  @Prop({ type: String, required: true })
  endpoint!: string;

  @Prop({ type: PushSubscriptionKeysSchema, required: true })
  keys!: PushSubscriptionKeys;

  createdAt!: Date;
  updatedAt!: Date;
}

export type PushSubscriptionDocument = HydratedDocument<PushSubscription>;
export const PushSubscriptionSchema =
  SchemaFactory.createForClass(PushSubscription);

PushSubscriptionSchema.index({ userId: 1, endpoint: 1 }, { unique: true });
