import { Inject, Injectable } from '@nestjs/common';
import {
  type Availability,
  AvailabilitySchema,
  type Condition,
  ConditionSchema,
  CountryCodeSchema,
  CurrencyCodeSchema,
  ObjectIdStringSchema,
} from '@buywise/dtos';
import type { JobDto } from '@buywise/dtos/sources';
import { z } from 'zod';
import type {
  CreatePriceAlertDto,
  ListNotificationsQueryDto,
  ListPriceAlertsQueryDto,
  NotificationDto,
  NotificationListResponseDto,
  PriceAlertDto,
  PriceAlertListResponseDto,
  PushSubscriptionCreateDto,
  PushSubscriptionDto,
  PushSubscriptionListResponseDto,
  UnreadCountResponseDto,
  UpdatePriceAlertDto,
  VapidPublicKeyResponseDto,
} from '@buywise/dtos/alerts';
import type { AuthSessionDto } from '@buywise/dtos/auth';
import { EMAIL_PORT, type EmailPort } from '#infra/email/email.port.js';
import { CatalogService } from '#modules/catalog/application/catalog.service.js';
import { MeService } from '#modules/me/application/me.service.js';
import { PricesService } from '#modules/prices/application/prices.service.js';
import {
  AlertBaselineMissingError,
  AlertCapReachedError,
  AlertNotFoundError,
  AlertVariantNotFoundError,
  NotificationNotFoundError,
  PushSubscriptionNotFoundError,
} from '../domain/alerts.errors.js';
import {
  buildAlertRuleKey,
  evaluateAlertAgainstOffer,
  intersectNotificationChannels,
} from '../domain/alerts.rules.js';
import {
  ALERT_PUSH_PORT,
  type AlertPushPort,
} from '../push/alert-push.port.js';
import { AlertsRepository } from '../repositories/alerts.repository.js';
import { PushSubscriptionsRepository } from '../repositories/push-subscription.repository.js';

const ACTIVE_ALERTS_CAP = 50;
const IDEMPOTENCY_WINDOW_MS = 24 * 60 * 60 * 1000;

const EvaluateAlertJobPayloadSchema = z.object({
  variantId: ObjectIdStringSchema,
  country: CountryCodeSchema,
  listingId: ObjectIdStringSchema,
  sellerId: ObjectIdStringSchema,
  priceMinor: z.number().int().nonnegative(),
  shippingMinor: z.number().int().nonnegative().optional(),
  currency: CurrencyCodeSchema,
  condition: ConditionSchema,
  availability: AvailabilitySchema,
});

@Injectable()
export class AlertsService {
  constructor(
    private readonly repo: AlertsRepository,
    private readonly pushRepo: PushSubscriptionsRepository,
    private readonly meService: MeService,
    private readonly catalog: CatalogService,
    private readonly prices: PricesService,
    @Inject(EMAIL_PORT) private readonly emailPort: EmailPort,
    @Inject(ALERT_PUSH_PORT) private readonly pushPort: AlertPushPort,
  ) {}

  getVapidPublicKey(): VapidPublicKeyResponseDto {
    return {
      configured: this.pushPort.isConfigured(),
      publicKey: this.pushPort.getPublicKey(),
    };
  }

  async listPushSubscriptions(
    session: AuthSessionDto | null,
  ): Promise<PushSubscriptionListResponseDto> {
    const userId = this.meService.assertAccount(session);
    const items = await this.pushRepo.listByUser(userId);
    return { items };
  }

  async upsertPushSubscription(
    session: AuthSessionDto | null,
    dto: PushSubscriptionCreateDto,
  ): Promise<PushSubscriptionDto> {
    const userId = this.meService.assertAccount(session);
    return this.pushRepo.upsertForUser(userId, dto);
  }

  async deletePushSubscription(
    session: AuthSessionDto | null,
    id: string,
  ): Promise<{ deleted: true }> {
    const userId = this.meService.assertAccount(session);
    const deleted = await this.pushRepo.deleteOwnedById(userId, id);
    if (!deleted) {
      throw new PushSubscriptionNotFoundError(id);
    }
    return { deleted: true };
  }

  async listAlerts(
    session: AuthSessionDto | null,
    query: ListPriceAlertsQueryDto,
  ): Promise<PriceAlertListResponseDto> {
    const userId = this.meService.assertAccount(session);
    return this.repo.listAlerts(userId, query);
  }

  async createAlert(
    session: AuthSessionDto | null,
    input: CreatePriceAlertDto,
    idempotencyKey: string,
  ): Promise<PriceAlertDto> {
    const userId = this.meService.assertAccount(session);

    const windowStart = new Date(Date.now() - IDEMPOTENCY_WINDOW_MS);
    const replayed = await this.repo.findAlertByIdempotencyKey(
      userId,
      idempotencyKey,
      windowStart,
    );
    if (replayed) {
      return replayed;
    }

    const ruleKey = buildAlertRuleKey({
      type: input.type,
      basis: input.basis,
      targetPriceMinor: input.targetPriceMinor,
      percentDrop: input.percentDrop,
      sellerIds: input.sellerIds,
      conditions: input.conditions,
    });

    const existingRule = await this.repo.findActiveAlertByRuleKey(
      userId,
      input.variantId,
      input.country,
      ruleKey,
    );
    if (existingRule) {
      return existingRule;
    }

    const variant = await this.catalog.findVariantById(input.variantId);
    if (!variant) {
      throw new AlertVariantNotFoundError(input.variantId);
    }

    let baselinePriceMinor: number | undefined;
    if (input.type === 'PERCENT_DROP') {
      const summary = await this.prices
        .getPriceSummary(variant.productId, {
          variantId: input.variantId,
          country: input.country,
          currency: input.currency,
          condition: input.conditions[0] ?? 'NEW',
        })
        .catch(() => null);
      if (!summary?.currentLowest?.priceMinor) {
        throw new AlertBaselineMissingError(input.variantId);
      }
      baselinePriceMinor = summary.currentLowest.priceMinor;
    }

    const activeCount = await this.repo.countActiveAlertsByUser(userId);
    if (activeCount >= ACTIVE_ALERTS_CAP) {
      throw new AlertCapReachedError(ACTIVE_ALERTS_CAP);
    }

    return this.repo.createOrReplayAlert({
      userId,
      productId: variant.productId,
      variantId: input.variantId,
      country: input.country,
      currency: input.currency,
      type: input.type,
      basis: input.basis,
      targetPriceMinor: input.targetPriceMinor,
      percentDrop: input.percentDrop,
      baselinePriceMinor,
      sellerIds: input.sellerIds,
      conditions: input.conditions,
      mode: input.mode,
      cooldownHours: input.cooldownHours,
      channels: input.channels,
      ruleKey,
      expiresAt: input.expiresAt ? new Date(input.expiresAt) : undefined,
      idempotencyKey,
    });
  }

  async updateAlert(
    session: AuthSessionDto | null,
    id: string,
    input: UpdatePriceAlertDto,
  ): Promise<PriceAlertDto> {
    const userId = this.meService.assertAccount(session);
    const current = await this.repo.findAlertByIdForUser(userId, id);
    if (!current) {
      throw new AlertNotFoundError(id);
    }

    const ruleKey = buildAlertRuleKey({
      type: current.type,
      basis: current.basis,
      targetPriceMinor: input.targetPriceMinor ?? current.targetPriceMinor,
      percentDrop: input.percentDrop ?? current.percentDrop,
      sellerIds: input.sellerIds ?? current.sellerIds,
      conditions: input.conditions ?? current.conditions,
    });

    const updated = await this.repo.updateAlert(userId, id, {
      ...input,
      ruleKey,
    });
    if (!updated) {
      throw new AlertNotFoundError(id);
    }
    return updated;
  }

  async deleteAlert(session: AuthSessionDto | null, id: string): Promise<void> {
    const userId = this.meService.assertAccount(session);
    const deleted = await this.repo.deleteAlert(userId, id);
    if (!deleted) {
      throw new AlertNotFoundError(id);
    }
  }

  async pauseAlert(
    session: AuthSessionDto | null,
    id: string,
  ): Promise<PriceAlertDto> {
    const userId = this.meService.assertAccount(session);
    const updated = await this.repo.setAlertStatus(
      userId,
      id,
      'PAUSED',
      'USER_PAUSED',
    );
    if (!updated) {
      throw new AlertNotFoundError(id);
    }
    return updated;
  }

  async resumeAlert(
    session: AuthSessionDto | null,
    id: string,
  ): Promise<PriceAlertDto> {
    const userId = this.meService.assertAccount(session);
    const updated = await this.repo.setAlertStatus(userId, id, 'ACTIVE');
    if (!updated) {
      throw new AlertNotFoundError(id);
    }
    return updated;
  }

  async evaluateAlertsForOffer(input: {
    readonly variantId: string;
    readonly country: string;
    readonly listingId: string;
    readonly sellerId: string;
    readonly priceMinor: number;
    readonly shippingMinor?: number;
    readonly currency: string;
    readonly condition: Condition;
    readonly availability: Availability;
    readonly userEmailLookup?: (userId: string) => Promise<string | null>;
  }): Promise<{ readonly evaluated: number; readonly triggered: number }> {
    const activeAlerts = await this.repo.findActiveAlertsByVariant(
      input.variantId,
      input.country,
    );

    let triggeredCount = 0;
    for (const alert of activeAlerts) {
      const evaluation = evaluateAlertAgainstOffer(alert, {
        sellerId: input.sellerId,
        condition: input.condition,
        availability: input.availability,
        priceMinor: input.priceMinor,
        shippingMinor: input.shippingMinor,
      });

      if (
        !evaluation.triggered ||
        evaluation.evaluatedPriceMinor === undefined
      ) {
        await this.repo.recordAlertEvaluation({
          alertId: alert.id,
          triggered: false,
        });
        continue;
      }

      triggeredCount += 1;
      const prefs = await this.meService.getNotificationPreferencesForUser(
        alert.userId,
      );
      const { sendChannels, skippedChannels } = intersectNotificationChannels(
        alert.channels,
        prefs,
      );

      const notifType =
        alert.type === 'BACK_IN_STOCK'
          ? 'BACK_IN_STOCK'
          : alert.type === 'PERCENT_DROP'
            ? 'PRICE_DROP'
            : 'TARGET_REACHED';

      const title =
        alert.type === 'BACK_IN_STOCK'
          ? 'Item back in stock'
          : 'Price alert triggered';
      const body = `Matched offer at ${evaluation.evaluatedPriceMinor} ${input.currency} (minor units).`;

      for (const ch of skippedChannels) {
        const dedupeKey = `${alert.id}|${input.listingId}|${evaluation.evaluatedPriceMinor}|${ch}`;
        await this.repo.createNotificationIfNew({
          userId: alert.userId,
          type: notifType,
          channel: ch,
          dedupeKey,
          title,
          body,
          data: {
            alertId: alert.id,
            productId: alert.productId,
            variantId: alert.variantId,
            listingId: input.listingId,
            sellerId: input.sellerId,
            priceMinor: evaluation.evaluatedPriceMinor,
            currency: input.currency,
          },
          deliveryStatus: 'SKIPPED',
        });
      }

      for (const ch of sendChannels) {
        const dedupeKey = `${alert.id}|${input.listingId}|${evaluation.evaluatedPriceMinor}|${ch}`;
        if (ch === 'IN_APP') {
          await this.repo.createNotificationIfNew({
            userId: alert.userId,
            type: notifType,
            channel: 'IN_APP',
            dedupeKey,
            title,
            body,
            data: {
              alertId: alert.id,
              productId: alert.productId,
              variantId: alert.variantId,
              listingId: input.listingId,
              sellerId: input.sellerId,
              priceMinor: evaluation.evaluatedPriceMinor,
              currency: input.currency,
            },
            deliveryStatus: 'SENT',
          });
          continue;
        }

        if (ch === 'EMAIL') {
          const email = input.userEmailLookup
            ? await input.userEmailLookup(alert.userId)
            : null;
          if (!email) {
            await this.repo.createNotificationIfNew({
              userId: alert.userId,
              type: notifType,
              channel: 'EMAIL',
              dedupeKey,
              title,
              body,
              data: {
                alertId: alert.id,
                productId: alert.productId,
                variantId: alert.variantId,
                listingId: input.listingId,
                sellerId: input.sellerId,
                priceMinor: evaluation.evaluatedPriceMinor,
                currency: input.currency,
              },
              deliveryStatus: 'SKIPPED',
              error: 'No verified email available',
            });
            continue;
          }

          const sendResult = await this.emailPort.send({
            toEmail: email,
            subject: title,
            textContent: body,
            idempotencyKey: dedupeKey,
          });
          await this.repo.createNotificationIfNew({
            userId: alert.userId,
            type: notifType,
            channel: 'EMAIL',
            dedupeKey,
            title,
            body,
            data: {
              alertId: alert.id,
              productId: alert.productId,
              variantId: alert.variantId,
              listingId: input.listingId,
              sellerId: input.sellerId,
              priceMinor: evaluation.evaluatedPriceMinor,
              currency: input.currency,
            },
            deliveryStatus: sendResult.sent ? 'SENT' : 'FAILED',
            providerMessageId: sendResult.providerMessageId,
            error: sendResult.error,
          });
          await this.repo.recordDeliveryOutcome(alert.id, sendResult.sent);
          continue;
        }

        if (ch === 'WEB_PUSH') {
          if (!this.pushPort.isConfigured()) {
            await this.repo.createNotificationIfNew({
              userId: alert.userId,
              type: notifType,
              channel: 'WEB_PUSH',
              dedupeKey,
              title,
              body,
              data: {
                alertId: alert.id,
                productId: alert.productId,
                variantId: alert.variantId,
                listingId: input.listingId,
                sellerId: input.sellerId,
                priceMinor: evaluation.evaluatedPriceMinor,
                currency: input.currency,
              },
              deliveryStatus: 'SKIPPED',
              error: 'Web push VAPID keys not configured',
            });
            continue;
          }

          const targets = await this.pushRepo.listTargetsByUser(alert.userId);
          if (targets.length === 0) {
            await this.repo.createNotificationIfNew({
              userId: alert.userId,
              type: notifType,
              channel: 'WEB_PUSH',
              dedupeKey,
              title,
              body,
              data: {
                alertId: alert.id,
                productId: alert.productId,
                variantId: alert.variantId,
                listingId: input.listingId,
                sellerId: input.sellerId,
                priceMinor: evaluation.evaluatedPriceMinor,
                currency: input.currency,
              },
              deliveryStatus: 'SKIPPED',
              error: 'No active push subscriptions',
            });
            continue;
          }

          let anySent = false;
          let lastError: string | undefined;
          for (const target of targets) {
            const pushResult = await this.pushPort.send(target, {
              title,
              body,
              url: '/settings/notifications',
              tag: `alert-${alert.id}`,
            });
            if (pushResult.outcome === 'SENT') {
              anySent = true;
            } else {
              if (pushResult.outcome === 'EXPIRED_410') {
                await this.pushRepo.deleteById(target.id);
              }
              lastError = pushResult.error;
            }
          }

          await this.repo.createNotificationIfNew({
            userId: alert.userId,
            type: notifType,
            channel: 'WEB_PUSH',
            dedupeKey,
            title,
            body,
            data: {
              alertId: alert.id,
              productId: alert.productId,
              variantId: alert.variantId,
              listingId: input.listingId,
              sellerId: input.sellerId,
              priceMinor: evaluation.evaluatedPriceMinor,
              currency: input.currency,
            },
            deliveryStatus: anySent ? 'SENT' : 'FAILED',
            error: anySent ? undefined : lastError,
          });
          await this.repo.recordDeliveryOutcome(alert.id, anySent);
        }
      }

      await this.repo.recordAlertEvaluation({
        alertId: alert.id,
        triggered: true,
        triggeredPriceMinor: evaluation.evaluatedPriceMinor,
        nextStatus: alert.mode === 'ONCE' ? 'TRIGGERED' : undefined,
        statusReason: alert.mode === 'ONCE' ? 'TRIGGERED_ONCE' : undefined,
      });
    }

    return { evaluated: activeAlerts.length, triggered: triggeredCount };
  }

  async listNotifications(
    session: AuthSessionDto | null,
    query: ListNotificationsQueryDto,
  ): Promise<NotificationListResponseDto> {
    const userId = this.meService.assertAccount(session);
    return this.repo.listNotifications(userId, query);
  }

  async getUnreadCount(
    session: AuthSessionDto | null,
  ): Promise<UnreadCountResponseDto> {
    const userId = this.meService.assertAccount(session);
    const unreadCount = await this.repo.countUnreadNotifications(userId);
    return { unreadCount };
  }

  async markNotificationRead(
    session: AuthSessionDto | null,
    id: string,
  ): Promise<NotificationDto> {
    const userId = this.meService.assertAccount(session);
    const updated = await this.repo.markNotificationRead(userId, id);
    if (!updated) {
      throw new NotificationNotFoundError(id);
    }
    return updated;
  }

  async markAllNotificationsRead(
    session: AuthSessionDto | null,
  ): Promise<void> {
    const userId = this.meService.assertAccount(session);
    await this.repo.markAllNotificationsRead(userId);
  }

  async executeQueuedJob(job: JobDto): Promise<void> {
    const parsed = EvaluateAlertJobPayloadSchema.safeParse(job.payload);
    if (!parsed.success) {
      return;
    }
    await this.evaluateAlertsForOffer(parsed.data);
  }
}
