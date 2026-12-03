import type {
  NotificationDto,
  PriceAlertDto,
  PushSubscriptionDto,
} from '@buywise/dtos/alerts';
import type { PushTargetSubscription } from '../push/alert-push.port.js';
import type { NotificationDocument } from './notification.schema.js';
import type { PriceAlertDocument } from './price-alert.schema.js';
import type { PushSubscriptionDocument } from './push-subscription.schema.js';

export function toPriceAlertDto(doc: PriceAlertDocument): PriceAlertDto {
  return {
    id: doc._id.toString(),
    userId: doc.userId,
    productId: doc.productId.toString(),
    variantId: doc.variantId.toString(),
    country: doc.country,
    currency: doc.currency,
    type: doc.type,
    basis: doc.basis,
    targetPriceMinor: doc.targetPriceMinor,
    percentDrop: doc.percentDrop,
    baselinePriceMinor: doc.baselinePriceMinor,
    sellerIds: doc.sellerIds.map((id) => id.toString()),
    conditions: [...doc.conditions],
    mode: doc.mode,
    cooldownHours: doc.cooldownHours,
    channels: [...doc.channels],
    ruleKey: doc.ruleKey,
    status: doc.status,
    statusReason: doc.statusReason,
    lastEvaluatedAt: doc.lastEvaluatedAt?.toISOString(),
    lastTriggeredAt: doc.lastTriggeredAt?.toISOString(),
    lastTriggeredPriceMinor: doc.lastTriggeredPriceMinor,
    triggerCount: doc.triggerCount,
    expiresAt: doc.expiresAt?.toISOString(),
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

export function toNotificationDto(doc: NotificationDocument): NotificationDto {
  return {
    id: doc._id.toString(),
    userId: doc.userId,
    type: doc.type,
    channel: doc.channel,
    dedupeKey: doc.dedupeKey,
    title: doc.title,
    body: doc.body,
    data: {
      alertId: doc.data.alertId?.toString(),
      productId: doc.data.productId?.toString(),
      variantId: doc.data.variantId?.toString(),
      listingId: doc.data.listingId?.toString(),
      sellerId: doc.data.sellerId?.toString(),
      priceMinor: doc.data.priceMinor,
      currency: doc.data.currency,
      researchSessionId: doc.data.researchSessionId?.toString(),
    },
    delivery: {
      status: doc.delivery.status,
      attempts: doc.delivery.attempts,
      lastAttemptAt: doc.delivery.lastAttemptAt?.toISOString(),
      sentAt: doc.delivery.sentAt?.toISOString(),
      error: doc.delivery.error,
      providerMessageId: doc.delivery.providerMessageId,
    },
    readAt: doc.readAt?.toISOString(),
    createdAt: doc.createdAt.toISOString(),
    expiresAt: doc.expiresAt.toISOString(),
  };
}

export function toPushSubscriptionDto(
  doc: PushSubscriptionDocument,
): PushSubscriptionDto {
  return {
    id: doc._id.toString(),
    userId: doc.userId,
    endpoint: doc.endpoint,
    createdAt: doc.createdAt.toISOString(),
  };
}

export function toPushTargetSubscription(
  doc: PushSubscriptionDocument,
): PushTargetSubscription {
  return {
    id: doc._id.toString(),
    endpoint: doc.endpoint,
    keys: {
      p256dh: doc.keys.p256dh,
      auth: doc.keys.auth,
    },
  };
}
