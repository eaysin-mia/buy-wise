import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { ApiEnv } from '#infra/env.js';
import type {
  EmailPort,
  SendEmailInput,
  SendEmailResult,
} from './email.port.js';

const BREVO_EMAIL_URL = 'https://api.brevo.com/v3/smtp/email';

function parseSender(rawFrom: string): { name: string; email: string } {
  const match = /^(.+?)\s*<([^>]+)>$/.exec(rawFrom.trim());
  if (match?.[1] && match[2]) {
    return { name: match[1].trim(), email: match[2].trim() };
  }
  return { name: 'BuyWise', email: rawFrom.trim() };
}

@Injectable()
export class BrevoEmailAdapter implements EmailPort {
  private readonly logger = new Logger(BrevoEmailAdapter.name);

  constructor(private readonly config: ConfigService<ApiEnv, true>) {}

  async send(input: SendEmailInput): Promise<SendEmailResult> {
    const apiKey = this.config.get('BREVO_API_KEY', { infer: true });
    const nodeEnv = this.config.get('NODE_ENV', { infer: true });
    if (!apiKey) {
      if (nodeEnv === 'production') {
        this.logger.error(
          'BREVO_API_KEY is missing in production; cannot send email',
        );
        return { sent: false, error: 'BREVO_API_KEY is not configured' };
      }
      this.logger.log(
        `[DEV EMAIL][BREVO] to=${input.toEmail} subject="${input.subject}" body="${input.textContent}"`,
      );
      return { sent: true, providerMessageId: 'dev-console' };
    }

    const from = parseSender(this.config.get('EMAIL_FROM', { infer: true }));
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
          sender: from,
          to: [{ email: input.toEmail, name: input.toName ?? input.toEmail }],
          subject: input.subject,
          textContent: input.textContent,
          ...(input.htmlContent ? { htmlContent: input.htmlContent } : {}),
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
      if (json.messageId) {
        this.logger.log(
          `Brevo email sent id=${json.messageId} to=${input.toEmail}`,
        );
      }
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
