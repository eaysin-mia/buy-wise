import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

@Schema({ _id: false })
export class SavedProductTrackingSubdoc {
  @Prop({ type: Boolean, default: true })
  enabled: boolean;

  @Prop({ type: Date })
  enabledAt?: Date;
}

@Schema({ collection: 'savedProduct', timestamps: true })
export class SavedProduct {
  @Prop({ type: String, required: true })
  userId: string;

  @Prop({ type: Types.ObjectId, required: true })
  productId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, required: true })
  variantId: Types.ObjectId;

  @Prop({ type: String, required: true })
  country: string;

  @Prop({ type: [Types.ObjectId], default: [] })
  preferredSellerIds: Types.ObjectId[];

  @Prop({ type: String })
  notes?: string;

  @Prop({ type: [String], default: [] })
  tags: string[];

  @Prop({
    type: SavedProductTrackingSubdoc,
    default: () => ({ enabled: true }),
  })
  tracking: SavedProductTrackingSubdoc;

  @Prop({ type: String })
  idempotencyKey?: string;

  createdAt: Date;
  updatedAt: Date;
}

export type SavedProductDocument = HydratedDocument<SavedProduct>;
export const SavedProductSchema = SchemaFactory.createForClass(SavedProduct);

SavedProductSchema.index(
  { userId: 1, variantId: 1, country: 1 },
  { unique: true },
);
SavedProductSchema.index({ userId: 1, createdAt: -1 });
SavedProductSchema.index({ variantId: 1, country: 1, 'tracking.enabled': 1 });
SavedProductSchema.index(
  { userId: 1, idempotencyKey: 1 },
  {
    unique: true,
    partialFilterExpression: { idempotencyKey: { $exists: true } },
  },
);
