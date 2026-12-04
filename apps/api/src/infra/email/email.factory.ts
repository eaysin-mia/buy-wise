import type { ConfigService } from '@nestjs/config';
import type { ApiEnv } from '#infra/env.js';
import type { BrevoEmailAdapter } from './brevo-email.adapter.js';
import type { EmailPort } from './email.port.js';
import type { ResendEmailAdapter } from './resend-email.adapter.js';

export function createEmailPort(
  config: ConfigService<ApiEnv, true>,
  resend: ResendEmailAdapter,
  brevo: BrevoEmailAdapter,
): EmailPort {
  const provider = config.get('EMAIL_PROVIDER', { infer: true });
  switch (provider) {
    case 'RESEND':
      return resend;
    case 'BREVO':
      return brevo;
    default: {
      const exhaustiveCheck: never = provider;
      throw new Error(`Unsupported EMAIL_PROVIDER: ${String(exhaustiveCheck)}`);
    }
  }
}
