import type { ConfigService } from '@nestjs/config';
import type { ApiEnv } from '#infra/env.js';
import type { AlertPushPort } from './alert-push.port.js';
import { VapidWebPushAdapter } from './providers/vapid-web-push.adapter.js';

export function createAlertPushPort(
  config: ConfigService<ApiEnv, true>,
  vapidAdapter: VapidWebPushAdapter,
): AlertPushPort {
  const provider = config.get('PUSH_PROVIDER', { infer: true });
  switch (provider) {
    case 'VAPID':
      return vapidAdapter;
    default: {
      const exhaustive: never = provider;
      throw new Error(`Unsupported PUSH_PROVIDER: ${String(exhaustive)}`);
    }
  }
}
