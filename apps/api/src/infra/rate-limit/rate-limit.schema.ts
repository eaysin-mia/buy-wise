import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type { HydratedDocument, Types } from 'mongoose';

@Schema({ collection: 'apiRateLimit' })
export class RateLimitBucketDocument {
  _id: Types.ObjectId;

  @Prop({ required: true })
  bucketKey: string;

  @Prop({ required: true, default: 0 })
  count: number;

  @Prop({ type: Date, required: true })
  expiresAt: Date;
}

export type RateLimitBucketHydratedDocument =
  HydratedDocument<RateLimitBucketDocument>;
export const RateLimitBucketSchema = SchemaFactory.createForClass(
  RateLimitBucketDocument,
);

RateLimitBucketSchema.index({ bucketKey: 1 }, { unique: true });
RateLimitBucketSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
