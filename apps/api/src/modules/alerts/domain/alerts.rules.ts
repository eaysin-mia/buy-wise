import type {
  AlertType,
  Availability,
  Condition,
  NotificationChannel,
  PriceBasis,
} from '@buywise/dtos';
import type { PriceAlertDto } from '@buywise/dtos/alerts';
import type { NotificationPreferencesDto } from '@buywise/dtos/me';

export function buildAlertRuleKey(input: {
  readonly type: AlertType;
  readonly basis: PriceBasis;
  readonly targetPriceMinor?: number;
  readonly percentDrop?: number;
  readonly sellerIds: readonly string[];
  readonly conditions: readonly Condition[];
}): string {
  const sellers = [...input.sellerIds].sort().join(',');
  const conditions = [...input.conditions].sort().join(',');
  return [
    input.type,
    input.basis,
    input.targetPriceMinor ?? '',
    input.percentDrop ?? '',
    sellers,
    conditions,
  ].join('|');
}

export interface AlertEvaluationOffer {
  readonly sellerId: string;
  readonly condition: Condition;
  readonly availability: Availability;
  readonly priceMinor: number;
  readonly shippingMinor?: number;
}

export function evaluateAlertAgainstOffer(
  alert: PriceAlertDto,
  offer: AlertEvaluationOffer,
  nowMs = Date.now(),
): { readonly triggered: boolean; readonly evaluatedPriceMinor?: number } {
  if (alert.status !== 'ACTIVE') {
    return { triggered: false };
  }

  if (alert.expiresAt && Date.parse(alert.expiresAt) <= nowMs) {
    return { triggered: false };
  }

  if (alert.sellerIds.length > 0 && !alert.sellerIds.includes(offer.sellerId)) {
    return { triggered: false };
  }

  if (!alert.conditions.includes(offer.condition)) {
    return { triggered: false };
  }

  if (offer.availability !== 'IN_STOCK') {
    return { triggered: false };
  }

  let effectivePrice = offer.priceMinor;
  if (alert.basis === 'ESTIMATED_TOTAL') {
    if (offer.shippingMinor === undefined) {
      return { triggered: false };
    }
    effectivePrice = offer.priceMinor + offer.shippingMinor;
  }

  if (alert.mode === 'REPEATING' && alert.lastTriggeredAt) {
    const cooldownMs = alert.cooldownHours * 60 * 60 * 1000;
    const elapsed = nowMs - Date.parse(alert.lastTriggeredAt);
    if (elapsed < cooldownMs) {
      return { triggered: false };
    }
    if (
      alert.lastTriggeredPriceMinor !== undefined &&
      effectivePrice >= alert.lastTriggeredPriceMinor
    ) {
      return { triggered: false };
    }
  }

  switch (alert.type) {
    case 'TARGET_PRICE':
      return {
        triggered:
          alert.targetPriceMinor !== undefined &&
          effectivePrice <= alert.targetPriceMinor,
        evaluatedPriceMinor: effectivePrice,
      };
    case 'PERCENT_DROP': {
      if (
        alert.baselinePriceMinor === undefined ||
        alert.percentDrop === undefined
      ) {
        return { triggered: false };
      }
      const threshold = Math.floor(
        alert.baselinePriceMinor * (1 - alert.percentDrop / 100),
      );
      return {
        triggered: effectivePrice <= threshold,
        evaluatedPriceMinor: effectivePrice,
      };
    }
    case 'BACK_IN_STOCK':
      return {
        triggered: true,
        evaluatedPriceMinor: effectivePrice,
      };
  }
}

export function intersectNotificationChannels(
  requested: readonly NotificationChannel[],
  preferences: NotificationPreferencesDto,
): {
  readonly sendChannels: NotificationChannel[];
  readonly skippedChannels: NotificationChannel[];
} {
  const sendChannels: NotificationChannel[] = [];
  const skippedChannels: NotificationChannel[] = [];

  for (const channel of requested) {
    if (channel === 'WEB_PUSH') {
      if (preferences.webPush) {
        sendChannels.push(channel);
      } else {
        skippedChannels.push(channel);
      }
      continue;
    }
    if (channel === 'EMAIL') {
      if (preferences.email) {
        sendChannels.push(channel);
      } else {
        skippedChannels.push(channel);
      }
      continue;
    }
    if (channel === 'IN_APP') {
      if (preferences.inApp) {
        sendChannels.push(channel);
      } else {
        skippedChannels.push(channel);
      }
    }
  }

  return { sendChannels, skippedChannels };
}
