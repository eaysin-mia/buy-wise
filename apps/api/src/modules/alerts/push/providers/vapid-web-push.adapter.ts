import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { sendNotification } from 'web-push';
import { z } from 'zod';
import type { ApiEnv } from '#infra/env.js';
import type {
  AlertPushPort,
  PushMessagePayload,
  PushTargetSubscription,
  SendPushResult,
} from '../alert-push.port.js';

const WebPushErrorSchema = z.object({
  statusCode: z.number().int().optional(),
  message: z.string().optional(),
});

@Injectable()
export class VapidWebPushAdapter implements AlertPushPort {
  constructor(private readonly config: ConfigService<ApiEnv, true>) {}

  private getVapidConfig(): {
    publicKey: string;
    privateKey: string;
    subject: string;
  } | null {
    const publicKey = this.config.get('VAPID_PUBLIC_KEY', { infer: true });
    const privateKey = this.config.get('VAPID_PRIVATE_KEY', { infer: true });
    const subject = this.config.get('VAPID_SUBJECT', { infer: true });
    if (!publicKey || !privateKey || !subject) {
      return null;
    }
    return { publicKey, privateKey, subject };
  }

  isConfigured(): boolean {
    return this.getVapidConfig() !== null;
  }

  getPublicKey(): string | null {
    return this.getVapidConfig()?.publicKey ?? null;
  }

  async send(
    subscription: PushTargetSubscription,
    payload: PushMessagePayload,
  ): Promise<SendPushResult> {
    const vapid = this.getVapidConfig();
    if (!vapid) {
      return {
        outcome: 'FAILED',
        error: 'VAPID keys are not configured',
      };
    }

    try {
      const result = await sendNotification(
        {
          endpoint: subscription.endpoint,
          keys: {
            p256dh: subscription.keys.p256dh,
            auth: subscription.keys.auth,
          },
        },
        JSON.stringify(payload),
        {
          vapidDetails: {
            subject: vapid.subject,
            publicKey: vapid.publicKey,
            privateKey: vapid.privateKey,
          },
          TTL: 3600,
        },
      );
      return {
        outcome: 'SENT',
        statusCode: result.statusCode,
      };
    } catch (err) {
      const parsed = WebPushErrorSchema.safeParse(err);
      const statusCode = parsed.success ? parsed.data.statusCode : undefined;
      if (statusCode === 410 || statusCode === 404) {
        return {
          outcome: 'EXPIRED_410',
          statusCode,
          error: 'Push subscription expired',
        };
      }
      return {
        outcome: 'FAILED',
        ...(statusCode !== undefined ? { statusCode } : {}),
        error:
          err instanceof Error
            ? err.message
            : (parsed.data?.message ?? 'Web push delivery failed'),
      };
    }
  }
}
