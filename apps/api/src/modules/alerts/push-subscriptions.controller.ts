import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
} from '@nestjs/common';
import { ObjectIdStringSchema } from '@buywise/dtos';
import {
  type PushSubscriptionCreateDto,
  PushSubscriptionCreateSchema,
  type PushSubscriptionDto,
  type PushSubscriptionListResponseDto,
  type VapidPublicKeyResponseDto,
} from '@buywise/dtos/alerts';
import type { AuthSessionDto } from '@buywise/dtos/auth';
import { Session } from '#infra/auth/auth.decorators.js';
import { AlertsService } from './application/alerts.service.js';

@Controller('v1/me/push-subscriptions')
export class PushSubscriptionsController {
  constructor(private readonly alertsService: AlertsService) {}

  @Get('vapid-key')
  getVapidPublicKey(): VapidPublicKeyResponseDto {
    return this.alertsService.getVapidPublicKey();
  }

  @Get()
  listPushSubscriptions(
    @Session() session: AuthSessionDto | null,
  ): Promise<PushSubscriptionListResponseDto> {
    return this.alertsService.listPushSubscriptions(session);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  upsertPushSubscription(
    @Session() session: AuthSessionDto | null,
    @Body({ schema: PushSubscriptionCreateSchema })
    body: PushSubscriptionCreateDto,
  ): Promise<PushSubscriptionDto> {
    return this.alertsService.upsertPushSubscription(session, body);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  deletePushSubscription(
    @Session() session: AuthSessionDto | null,
    @Param('id', { schema: ObjectIdStringSchema }) id: string,
  ): Promise<{ deleted: true }> {
    return this.alertsService.deletePushSubscription(session, id);
  }
}
