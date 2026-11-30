import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { EmbeddingOwnerTypeSchema } from '@buywise/dtos/ai';
import type { EmbeddingOwnerType } from '@buywise/dtos/ai';
import { Types } from 'mongoose';
import type { HydratedDocument } from 'mongoose';

@Schema({
  collection: 'embedding',
  timestamps: { createdAt: true, updatedAt: false },
})
export class EmbeddingDocument {
  @Prop({
    type: String,
    required: true,
    enum: EmbeddingOwnerTypeSchema.options,
  })
  ownerType!: EmbeddingOwnerType;

  @Prop({ type: Types.ObjectId, required: true })
  ownerId!: Types.ObjectId;

  @Prop({ type: String, required: true })
  model!: string;

  @Prop({ type: Number, required: true })
  dimensions!: number;

  @Prop({ type: String, required: true })
  textHash!: string;

  @Prop({ type: [Number], required: true })
  vector!: number[];

  createdAt!: Date;
}

export type EmbeddingHydratedDocument = HydratedDocument<EmbeddingDocument>;
export const EmbeddingSchema = SchemaFactory.createForClass(EmbeddingDocument);

EmbeddingSchema.index({ ownerType: 1, ownerId: 1, model: 1 }, { unique: true });
