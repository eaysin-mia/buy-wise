import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type {
  AlertMode,
  AlertStatus,
  AlertStatusReason,
  AlertType,
  Condition,
  DeliveryStatus,
  NotificationChannel,
  NotificationType,
  PriceBasis,
} from '@buywise/dtos';
import type {
  ListNotificationsQueryDto,
  ListPriceAlertsQueryDto,
  NotificationDto,
  PriceAlertDto,
  UpdatePriceAlertDto,
} from '@buywise/dtos/alerts';
import { Model, type QueryFilter, Types } from 'mongoose';
import { toNotificationDto, toPriceAlertDto } from './alerts.mapper.js';
import {
  Notification,
  type NotificationDocument,
} from './notification.schema.js';
import { PriceAlert, type PriceAlertDocument } from './price-alert.schema.js';

function isMongoDuplicateKeyError(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as { code?: unknown }).code === 11000
  );
}

@Injectable()
export class AlertsRepository {
  constructor(
    @InjectModel(PriceAlert.name)
    private readonly alertModel: Model<PriceAlertDocument>,
    @InjectModel(Notification.name)
    private readonly notificationModel: Model<NotificationDocument>,
  ) {}

  async countActiveAlertsByUser(userId: string): Promise<number> {
    return this.alertModel.countDocuments({ userId, status: 'ACTIVE' }).exec();
  }

  async findAlertByIdempotencyKey(
    userId: string,
    idempotencyKey: string,
    windowStart: Date,
  ): Promise<PriceAlertDto | null> {
    const doc = await this.alertModel
      .findOne({
        userId,
        idempotencyKey,
        createdAt: { $gte: windowStart },
      })
      .exec();
    return doc ? toPriceAlertDto(doc) : null;
  }

  async findActiveAlertByRuleKey(
    userId: string,
    variantId: string,
    country: string,
    ruleKey: string,
  ): Promise<PriceAlertDto | null> {
    const doc = await this.alertModel
      .findOne({
        userId,
        variantId: new Types.ObjectId(variantId),
        country,
        ruleKey,
        status: 'ACTIVE',
      })
      .exec();
    return doc ? toPriceAlertDto(doc) : null;
  }

  async createOrReplayAlert(input: {
    readonly userId: string;
    readonly productId: string;
    readonly variantId: string;
    readonly country: string;
    readonly currency: string;
    readonly type: AlertType;
    readonly basis: PriceBasis;
    readonly targetPriceMinor?: number;
    readonly percentDrop?: number;
    readonly baselinePriceMinor?: number;
    readonly sellerIds: readonly string[];
    readonly conditions: readonly Condition[];
    readonly mode: AlertMode;
    readonly cooldownHours: number;
    readonly channels: readonly NotificationChannel[];
    readonly ruleKey: string;
    readonly expiresAt?: Date;
    readonly idempotencyKey: string;
  }): Promise<PriceAlertDto> {
    try {
      const doc = await this.alertModel.create({
        userId: input.userId,
        productId: new Types.ObjectId(input.productId),
        variantId: new Types.ObjectId(input.variantId),
        country: input.country,
        currency: input.currency,
        type: input.type,
        basis: input.basis,
        targetPriceMinor: input.targetPriceMinor,
        percentDrop: input.percentDrop,
        baselinePriceMinor: input.baselinePriceMinor,
        sellerIds: input.sellerIds.map((id) => new Types.ObjectId(id)),
        conditions: [...input.conditions],
        mode: input.mode,
        cooldownHours: input.cooldownHours,
        channels: [...input.channels],
        ruleKey: input.ruleKey,
        status: 'ACTIVE',
        triggerCount: 0,
        consecutiveDeliveryFailures: 0,
        expiresAt: input.expiresAt,
        idempotencyKey: input.idempotencyKey,
      });
      return toPriceAlertDto(doc);
    } catch (err) {
      if (isMongoDuplicateKeyError(err)) {
        const byKey = await this.alertModel
          .findOne({
            userId: input.userId,
            idempotencyKey: input.idempotencyKey,
          })
          .exec();
        if (byKey) return toPriceAlertDto(byKey);

        const byRule = await this.findActiveAlertByRuleKey(
          input.userId,
          input.variantId,
          input.country,
          input.ruleKey,
        );
        if (byRule) return byRule;
      }
      throw err;
    }
  }

  async listAlerts(
    userId: string,
    query: ListPriceAlertsQueryDto,
  ): Promise<{ items: PriceAlertDto[]; nextCursor: string | null }> {
    const filter: QueryFilter<PriceAlertDocument> = { userId };
    if (query.status) {
      filter.status = query.status;
    }
    if (query.cursor && Types.ObjectId.isValid(query.cursor)) {
      filter._id = { $lt: new Types.ObjectId(query.cursor) };
    }
    const limit = Math.min(query.limit, 50);
    const docs = await this.alertModel
      .find(filter)
      .sort({ _id: -1 })
      .limit(limit + 1)
      .exec();

    const hasMore = docs.length > limit;
    const sliced = hasMore ? docs.slice(0, limit) : docs;
    return {
      items: sliced.map(toPriceAlertDto),
      nextCursor: hasMore ? (sliced.at(-1)?._id.toString() ?? null) : null,
    };
  }

  async findAlertByIdForUser(
    userId: string,
    id: string,
  ): Promise<PriceAlertDto | null> {
    if (!Types.ObjectId.isValid(id)) return null;
    const doc = await this.alertModel
      .findOne({ _id: new Types.ObjectId(id), userId })
      .exec();
    return doc ? toPriceAlertDto(doc) : null;
  }

  async updateAlert(
    userId: string,
    id: string,
    input: UpdatePriceAlertDto & { ruleKey?: string },
  ): Promise<PriceAlertDto | null> {
    if (!Types.ObjectId.isValid(id)) return null;
    const setFields: Record<string, unknown> = {};
    const unsetFields: Record<string, 1> = {};

    if (input.targetPriceMinor !== undefined) {
      setFields.targetPriceMinor = input.targetPriceMinor;
    }
    if (input.percentDrop !== undefined) {
      setFields.percentDrop = input.percentDrop;
    }
    if (input.sellerIds !== undefined) {
      setFields.sellerIds = input.sellerIds.map(
        (sid) => new Types.ObjectId(sid),
      );
    }
    if (input.conditions !== undefined) {
      setFields.conditions = input.conditions;
    }
    if (input.mode !== undefined) {
      setFields.mode = input.mode;
    }
    if (input.cooldownHours !== undefined) {
      setFields.cooldownHours = input.cooldownHours;
    }
    if (input.channels !== undefined) {
      setFields.channels = input.channels;
    }
    if (input.ruleKey !== undefined) {
      setFields.ruleKey = input.ruleKey;
    }
    if (input.expiresAt === null) {
      unsetFields.expiresAt = 1;
    } else if (input.expiresAt !== undefined) {
      setFields.expiresAt = new Date(input.expiresAt);
    }

    const update: Record<string, unknown> = {};
    if (Object.keys(setFields).length > 0) update.$set = setFields;
    if (Object.keys(unsetFields).length > 0) update.$unset = unsetFields;

    const doc = await this.alertModel
      .findOneAndUpdate(
        { _id: new Types.ObjectId(id), userId },
        Object.keys(update).length > 0 ? update : { $set: {} },
        { returnDocument: 'after' },
      )
      .exec();
    return doc ? toPriceAlertDto(doc) : null;
  }

  async setAlertStatus(
    userId: string,
    id: string,
    status: AlertStatus,
    statusReason?: AlertStatusReason,
  ): Promise<PriceAlertDto | null> {
    if (!Types.ObjectId.isValid(id)) return null;
    const update: Record<string, unknown> = { $set: { status } };
    if (statusReason) {
      (update.$set as Record<string, unknown>).statusReason = statusReason;
    } else {
      update.$unset = { statusReason: 1 };
    }
    const doc = await this.alertModel
      .findOneAndUpdate({ _id: new Types.ObjectId(id), userId }, update, {
        returnDocument: 'after',
      })
      .exec();
    return doc ? toPriceAlertDto(doc) : null;
  }

  async deleteAlert(userId: string, id: string): Promise<boolean> {
    if (!Types.ObjectId.isValid(id)) return false;
    const res = await this.alertModel
      .deleteOne({ _id: new Types.ObjectId(id), userId })
      .exec();
    return res.deletedCount > 0;
  }

  async findActiveAlertsByVariant(
    variantId: string,
    country: string,
  ): Promise<PriceAlertDto[]> {
    if (!Types.ObjectId.isValid(variantId)) return [];
    const docs = await this.alertModel
      .find({
        variantId: new Types.ObjectId(variantId),
        country,
        status: 'ACTIVE',
      })
      .exec();
    return docs.map(toPriceAlertDto);
  }

  async recordAlertEvaluation(input: {
    readonly alertId: string;
    readonly triggered: boolean;
    readonly triggeredPriceMinor?: number;
    readonly nextStatus?: AlertStatus;
    readonly statusReason?: AlertStatusReason;
  }): Promise<void> {
    const update: Record<string, unknown> = {
      $set: {
        lastEvaluatedAt: new Date(),
      },
    };
    const setObj = update.$set as Record<string, unknown>;
    if (input.triggered) {
      setObj.lastTriggeredAt = new Date();
      if (input.triggeredPriceMinor !== undefined) {
        setObj.lastTriggeredPriceMinor = input.triggeredPriceMinor;
      }
      update.$inc = { triggerCount: 1 };
    }
    if (input.nextStatus) {
      setObj.status = input.nextStatus;
    }
    if (input.statusReason) {
      setObj.statusReason = input.statusReason;
    }
    await this.alertModel
      .updateOne({ _id: new Types.ObjectId(input.alertId) }, update)
      .exec();
  }

  async recordDeliveryOutcome(
    alertId: string,
    succeeded: boolean,
  ): Promise<void> {
    if (succeeded) {
      await this.alertModel
        .updateOne(
          { _id: new Types.ObjectId(alertId) },
          { $set: { consecutiveDeliveryFailures: 0 } },
        )
        .exec();
      return;
    }
    const doc = await this.alertModel
      .findOneAndUpdate(
        { _id: new Types.ObjectId(alertId) },
        { $inc: { consecutiveDeliveryFailures: 1 } },
        { returnDocument: 'after' },
      )
      .exec();
    if (doc && doc.consecutiveDeliveryFailures >= 3) {
      await this.alertModel
        .updateOne(
          { _id: doc._id },
          {
            $set: {
              status: 'DELIVERY_FAILING',
              statusReason: 'EMAIL_BOUNCED',
            },
          },
        )
        .exec();
    }
  }

  async createNotificationIfNew(input: {
    readonly userId: string;
    readonly type: NotificationType;
    readonly channel: NotificationChannel;
    readonly dedupeKey: string;
    readonly title: string;
    readonly body: string;
    readonly data: {
      readonly alertId?: string;
      readonly productId?: string;
      readonly variantId?: string;
      readonly listingId?: string;
      readonly sellerId?: string;
      readonly priceMinor?: number;
      readonly currency?: string;
      readonly researchSessionId?: string;
    };
    readonly deliveryStatus: DeliveryStatus;
    readonly providerMessageId?: string;
    readonly error?: string;
  }): Promise<NotificationDto | null> {
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 90 * 24 * 60 * 60 * 1000);
    try {
      const doc = await this.notificationModel.create({
        userId: input.userId,
        type: input.type,
        channel: input.channel,
        dedupeKey: input.dedupeKey,
        title: input.title,
        body: input.body,
        data: {
          alertId: input.data.alertId
            ? new Types.ObjectId(input.data.alertId)
            : undefined,
          productId: input.data.productId
            ? new Types.ObjectId(input.data.productId)
            : undefined,
          variantId: input.data.variantId
            ? new Types.ObjectId(input.data.variantId)
            : undefined,
          listingId: input.data.listingId
            ? new Types.ObjectId(input.data.listingId)
            : undefined,
          sellerId: input.data.sellerId
            ? new Types.ObjectId(input.data.sellerId)
            : undefined,
          priceMinor: input.data.priceMinor,
          currency: input.data.currency,
          researchSessionId: input.data.researchSessionId
            ? new Types.ObjectId(input.data.researchSessionId)
            : undefined,
        },
        delivery: {
          status: input.deliveryStatus,
          attempts: input.deliveryStatus === 'SKIPPED' ? 0 : 1,
          lastAttemptAt: input.deliveryStatus === 'SKIPPED' ? undefined : now,
          sentAt: input.deliveryStatus === 'SENT' ? now : undefined,
          error: input.error,
          providerMessageId: input.providerMessageId,
        },
        expiresAt,
      });
      return toNotificationDto(doc);
    } catch (err) {
      if (isMongoDuplicateKeyError(err)) {
        return null;
      }
      throw err;
    }
  }

  async listNotifications(
    userId: string,
    query: ListNotificationsQueryDto,
  ): Promise<{ items: NotificationDto[]; nextCursor: string | null }> {
    const filter: QueryFilter<NotificationDocument> = {
      userId,
      channel: 'IN_APP',
    };
    if (query.unreadOnly) {
      filter.readAt = { $exists: false };
    }
    if (query.cursor && Types.ObjectId.isValid(query.cursor)) {
      filter._id = { $lt: new Types.ObjectId(query.cursor) };
    }
    const limit = Math.min(query.limit, 50);
    const docs = await this.notificationModel
      .find(filter)
      .sort({ _id: -1 })
      .limit(limit + 1)
      .exec();

    const hasMore = docs.length > limit;
    const sliced = hasMore ? docs.slice(0, limit) : docs;
    return {
      items: sliced.map(toNotificationDto),
      nextCursor: hasMore ? (sliced.at(-1)?._id.toString() ?? null) : null,
    };
  }

  async countUnreadNotifications(userId: string): Promise<number> {
    return this.notificationModel
      .countDocuments({
        userId,
        channel: 'IN_APP',
        readAt: { $exists: false },
      })
      .exec();
  }

  async markNotificationRead(
    userId: string,
    id: string,
  ): Promise<NotificationDto | null> {
    if (!Types.ObjectId.isValid(id)) return null;
    const doc = await this.notificationModel
      .findOneAndUpdate(
        { _id: new Types.ObjectId(id), userId },
        { $set: { readAt: new Date() } },
        { returnDocument: 'after' },
      )
      .exec();
    return doc ? toNotificationDto(doc) : null;
  }

  async markAllNotificationsRead(userId: string): Promise<void> {
    await this.notificationModel
      .updateMany(
        { userId, channel: 'IN_APP', readAt: { $exists: false } },
        { $set: { readAt: new Date() } },
      )
      .exec();
  }
}
