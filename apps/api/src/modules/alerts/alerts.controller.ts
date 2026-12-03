import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ObjectIdStringSchema } from '@buywise/dtos';
import {
  type CreatePriceAlertDto,
  CreatePriceAlertSchema,
  type ListNotificationsQueryDto,
  ListNotificationsQuerySchema,
  type ListPriceAlertsQueryDto,
  ListPriceAlertsQuerySchema,
  type NotificationDto,
  type NotificationListResponseDto,
  type PriceAlertDto,
  type PriceAlertListResponseDto,
  type UnreadCountResponseDto,
  type UpdatePriceAlertDto,
  UpdatePriceAlertSchema,
} from '@buywise/dtos/alerts';
import type { AuthSessionDto } from '@buywise/dtos/auth';
import { IdempotencyKeyHeaderSchema } from '@buywise/dtos/research';
import { Session } from '#infra/auth/auth.decorators.js';
import { IdempotencyKey } from '#infra/http/idempotency-key.decorator.js';
import { AlertsService } from './application/alerts.service.js';

@Controller('v1/me')
export class AlertsController {
  constructor(private readonly alertsService: AlertsService) {}

  @Get('alerts')
  listAlerts(
    @Session() session: AuthSessionDto | null,
    @Query({ schema: ListPriceAlertsQuerySchema })
    query: ListPriceAlertsQueryDto,
  ): Promise<PriceAlertListResponseDto> {
    return this.alertsService.listAlerts(session, query);
  }

  @Post('alerts')
  createAlert(
    @Session() session: AuthSessionDto | null,
    @IdempotencyKey({ schema: IdempotencyKeyHeaderSchema })
    idempotencyKey: string,
    @Body({ schema: CreatePriceAlertSchema }) body: CreatePriceAlertDto,
  ): Promise<PriceAlertDto> {
    return this.alertsService.createAlert(session, body, idempotencyKey);
  }

  @Patch('alerts/:id')
  updateAlert(
    @Session() session: AuthSessionDto | null,
    @Param('id', { schema: ObjectIdStringSchema }) id: string,
    @Body({ schema: UpdatePriceAlertSchema }) body: UpdatePriceAlertDto,
  ): Promise<PriceAlertDto> {
    return this.alertsService.updateAlert(session, id, body);
  }

  @Delete('alerts/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  deleteAlert(
    @Session() session: AuthSessionDto | null,
    @Param('id', { schema: ObjectIdStringSchema }) id: string,
  ): Promise<void> {
    return this.alertsService.deleteAlert(session, id);
  }

  @Post('alerts/:id/pause')
  @HttpCode(HttpStatus.OK)
  pauseAlert(
    @Session() session: AuthSessionDto | null,
    @Param('id', { schema: ObjectIdStringSchema }) id: string,
  ): Promise<PriceAlertDto> {
    return this.alertsService.pauseAlert(session, id);
  }

  @Post('alerts/:id/resume')
  @HttpCode(HttpStatus.OK)
  resumeAlert(
    @Session() session: AuthSessionDto | null,
    @Param('id', { schema: ObjectIdStringSchema }) id: string,
  ): Promise<PriceAlertDto> {
    return this.alertsService.resumeAlert(session, id);
  }

  @Get('notifications')
  listNotifications(
    @Session() session: AuthSessionDto | null,
    @Query({ schema: ListNotificationsQuerySchema })
    query: ListNotificationsQueryDto,
  ): Promise<NotificationListResponseDto> {
    return this.alertsService.listNotifications(session, query);
  }

  @Get('notifications/unread-count')
  getUnreadCount(
    @Session() session: AuthSessionDto | null,
  ): Promise<UnreadCountResponseDto> {
    return this.alertsService.getUnreadCount(session);
  }

  @Post('notifications/read-all')
  @HttpCode(HttpStatus.NO_CONTENT)
  markAllNotificationsRead(
    @Session() session: AuthSessionDto | null,
  ): Promise<void> {
    return this.alertsService.markAllNotificationsRead(session);
  }

  @Post('notifications/:id/read')
  @HttpCode(HttpStatus.OK)
  markNotificationRead(
    @Session() session: AuthSessionDto | null,
    @Param('id', { schema: ObjectIdStringSchema }) id: string,
  ): Promise<NotificationDto> {
    return this.alertsService.markNotificationRead(session, id);
  }
}
