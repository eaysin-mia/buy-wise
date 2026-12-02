import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { InfraModule } from '#infra/infra.module.js';
import { CatalogModule } from '#modules/catalog/catalog.module.js';
import { MeModule } from '#modules/me/me.module.js';
import { PricesModule } from '#modules/prices/prices.module.js';
import { AlertsController } from './alerts.controller.js';
import { AlertsService } from './application/alerts.service.js';
import { ALERT_EMAIL_PORT } from './email/alert-email.port.js';
import { BrevoEmailAdapter } from './email/brevo-email.adapter.js';
import { AlertsRepository } from './repositories/alerts.repository.js';
import {
  Notification,
  NotificationSchema,
} from './repositories/notification.schema.js';
import {
  PriceAlert,
  PriceAlertSchema,
} from './repositories/price-alert.schema.js';

@Module({
  imports: [
    InfraModule,
    MeModule,
    CatalogModule,
    PricesModule,
    MongooseModule.forFeature([
      { name: PriceAlert.name, schema: PriceAlertSchema },
      { name: Notification.name, schema: NotificationSchema },
    ]),
  ],
  controllers: [AlertsController],
  providers: [
    AlertsRepository,
    BrevoEmailAdapter,
    { provide: ALERT_EMAIL_PORT, useExisting: BrevoEmailAdapter },
    AlertsService,
  ],
  exports: [AlertsService],
})
export class AlertsModule {}
