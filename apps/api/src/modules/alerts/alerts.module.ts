import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { InfraModule } from '#infra/infra.module.js';
import { CatalogModule } from '#modules/catalog/catalog.module.js';
import { MeModule } from '#modules/me/me.module.js';
import { PricesModule } from '#modules/prices/prices.module.js';
import { AlertsController } from './alerts.controller.js';
import { AlertsService } from './application/alerts.service.js';
import { ALERT_EMAIL_PORT } from './email/alert-email.port.js';
import { BrevoEmailAdapter } from './email/brevo-email.adapter.js';
import { ALERT_PUSH_PORT } from './push/alert-push.port.js';
import { VapidWebPushAdapter } from './push/providers/vapid-web-push.adapter.js';
import { createAlertPushPort } from './push/push.factory.js';
import { PushSubscriptionsController } from './push-subscriptions.controller.js';
import { AlertsRepository } from './repositories/alerts.repository.js';
import {
  Notification,
  NotificationSchema,
} from './repositories/notification.schema.js';
import {
  PriceAlert,
  PriceAlertSchema,
} from './repositories/price-alert.schema.js';
import { PushSubscriptionsRepository } from './repositories/push-subscription.repository.js';
import {
  PushSubscription,
  PushSubscriptionSchema,
} from './repositories/push-subscription.schema.js';

@Module({
  imports: [
    InfraModule,
    MeModule,
    CatalogModule,
    PricesModule,
    MongooseModule.forFeature([
      { name: PriceAlert.name, schema: PriceAlertSchema },
      { name: Notification.name, schema: NotificationSchema },
      { name: PushSubscription.name, schema: PushSubscriptionSchema },
    ]),
  ],
  controllers: [AlertsController, PushSubscriptionsController],
  providers: [
    AlertsRepository,
    PushSubscriptionsRepository,
    BrevoEmailAdapter,
    VapidWebPushAdapter,
    { provide: ALERT_EMAIL_PORT, useExisting: BrevoEmailAdapter },
    {
      provide: ALERT_PUSH_PORT,
      inject: [ConfigService, VapidWebPushAdapter],
      useFactory: createAlertPushPort,
    },
    AlertsService,
  ],
  exports: [AlertsService],
})
export class AlertsModule {}
