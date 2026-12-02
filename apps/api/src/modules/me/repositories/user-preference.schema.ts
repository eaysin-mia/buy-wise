import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type { ImportanceLevel, PremiumPreference } from '@buywise/dtos';
import { HydratedDocument, Types } from 'mongoose';

@Schema({ _id: false })
export class NotificationPreferencesSubdoc {
  @Prop({ type: Boolean, default: true })
  email: boolean;

  @Prop({ type: Boolean, default: false })
  webPush: boolean;

  @Prop({ type: Boolean, default: true })
  inApp: boolean;
}

@Schema({ collection: 'userPreference', timestamps: true })
export class UserPreference {
  @Prop({ type: String, required: true, unique: true })
  userId: string;

  @Prop({ type: String })
  country?: string;

  @Prop({ type: String })
  currency?: string;

  @Prop({ type: String })
  locale?: string;

  @Prop({ type: String })
  budgetSensitivity?: ImportanceLevel;

  @Prop({ type: String })
  longevityPreference?: ImportanceLevel;

  @Prop({ type: String })
  repairabilityImportance?: ImportanceLevel;

  @Prop({ type: String })
  warrantyImportance?: ImportanceLevel;

  @Prop({ type: String })
  localSellerPreference?: ImportanceLevel;

  @Prop({ type: String })
  premiumPreference?: PremiumPreference;

  @Prop({ type: [Types.ObjectId], default: [] })
  preferredBrandIds: Types.ObjectId[];

  @Prop({ type: [Types.ObjectId], default: [] })
  avoidedBrandIds: Types.ObjectId[];

  @Prop({
    type: NotificationPreferencesSubdoc,
    default: () => ({ email: true, webPush: false, inApp: true }),
  })
  notifications: NotificationPreferencesSubdoc;

  createdAt: Date;
  updatedAt: Date;
}

export type UserPreferenceDocument = HydratedDocument<UserPreference>;
export const UserPreferenceSchema =
  SchemaFactory.createForClass(UserPreference);
