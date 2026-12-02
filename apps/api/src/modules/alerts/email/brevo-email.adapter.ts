import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { ApiEnv } from '#infra/env.js';
import type {
  AlertEmailPort,
  SendAlertEmailInput,
  SendAlertEmailResult,
} from './alert-email.port.js';

const BREVO_EMAIL_URL = 'https://api.brevo.com/v3/smtp/email';

@Injectable()
export class BrevoEmailAdapter implements AlertEmailPort {
  private readonly logger = new Logger(BrevoEmailAdapter.name);

  constructor(private readonly config: ConfigService<ApiEnv, true>) {}

  async send(input: SendAlertEmailInput): Promise<SendAlertEmailResult> {
    const apiKey = this.config.get('BREVO_API_KEY', { infer: true });
    if (!apiKey) {
      this.logger.log(
        `[DEV EMAIL] to=${input.toEmail} subject="${input.subject}" body="${input.textContent}"`,
      );
      return { sent: true, providerMessageId: 'dev-console' };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10_000);
    try {
      const response = await fetch(BREVO_EMAIL_URL, {
        method: 'POST',
        headers: {
          'api-key': apiKey,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          sender: { name: 'BuyWise Alerts', email: 'alerts@buywise.local' },
          to: [{ email: input.toEmail, name: input.toName ?? input.toEmail }],
          subject: input.subject,
          textContent: input.textContent,
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        const text = await response.text().catch(() => '');
        return {
          sent: false,
          error: `Brevo HTTP ${response.status}: ${text.slice(0, 200)}`,
        };
      }

      const json = (await response.json()) as { messageId?: string };
      return { sent: true, providerMessageId: json.messageId };
    } catch (err) {
      return {
        sent: false,
        error: err instanceof Error ? err.message : 'Email send failed',
      };
    } finally {
      clearTimeout(timer);
    }
  }
}
