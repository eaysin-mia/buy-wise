import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Resend } from 'resend';
import type { ApiEnv } from '#infra/env.js';
import type {
  EmailPort,
  SendEmailInput,
  SendEmailResult,
} from './email.port.js';

const MAX_RETRIES = 2;
const BASE_BACKOFF_MS = 250;

export interface ResendErrorLike {
  readonly message: string;
  readonly name: string;
  readonly statusCode?: number | null;
}

export interface ResendClientLike {
  readonly emails: {
    send(
      payload: {
        from: string;
        to: string[];
        subject: string;
        text: string;
        html?: string;
      },
      options?: { idempotencyKey?: string },
    ): Promise<{
      data: { id: string } | null;
      error: ResendErrorLike | null;
    }>;
  };
}

function isRetryableResendError(error: ResendErrorLike): boolean {
  const status = error.statusCode ?? null;
  if (status === 429) {
    return true;
  }
  if (status !== null && status >= 500) {
    return true;
  }
  if (
    error.name === 'rate_limit_exceeded' ||
    error.name === 'internal_server_error' ||
    error.name === 'application_error'
  ) {
    return true;
  }
  return false;
}

@Injectable()
export class ResendEmailAdapter implements EmailPort {
  private readonly logger = new Logger(ResendEmailAdapter.name);
  private client: ResendClientLike | null = null;
  private clientApiKey: string | null = null;

  constructor(private readonly config: ConfigService<ApiEnv, true>) {}

  protected createClient(apiKey: string): ResendClientLike {
    return new Resend(apiKey);
  }

  protected sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  private getClient(apiKey: string): ResendClientLike {
    if (!this.client || this.clientApiKey !== apiKey) {
      this.client = this.createClient(apiKey);
      this.clientApiKey = apiKey;
    }
    return this.client;
  }

  async send(input: SendEmailInput): Promise<SendEmailResult> {
    const apiKey = this.config.get('RESEND_API_KEY', { infer: true });
    const nodeEnv = this.config.get('NODE_ENV', { infer: true });
    if (!apiKey) {
      if (nodeEnv === 'production') {
        this.logger.error(
          'RESEND_API_KEY is missing in production; cannot send email',
        );
        return { sent: false, error: 'RESEND_API_KEY is not configured' };
      }
      this.logger.log(
        `[DEV EMAIL][RESEND] to=${input.toEmail} subject="${input.subject}" body="${input.textContent}"`,
      );
      return { sent: true, providerMessageId: 'dev-console' };
    }

    const from = this.config.get('EMAIL_FROM', { infer: true });
    const to = input.toName
      ? `${input.toName} <${input.toEmail}>`
      : input.toEmail;
    const client = this.getClient(apiKey);

    for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
      try {
        const { data, error } = await client.emails.send(
          {
            from,
            to: [to],
            subject: input.subject,
            text: input.textContent,
            ...(input.htmlContent ? { html: input.htmlContent } : {}),
          },
          input.idempotencyKey
            ? { idempotencyKey: input.idempotencyKey }
            : undefined,
        );

        if (!error) {
          if (data?.id) {
            this.logger.log(
              `Resend email sent id=${data.id} to=${input.toEmail}`,
            );
          }
          return { sent: true, providerMessageId: data?.id };
        }

        if (!isRetryableResendError(error) || attempt === MAX_RETRIES) {
          this.logger.warn(
            `Resend send failed (${error.name}): ${error.message}`,
          );
          return {
            sent: false,
            error: `Resend ${error.name}: ${error.message}`.slice(0, 240),
          };
        }
      } catch (err) {
        if (attempt === MAX_RETRIES) {
          const message =
            err instanceof Error ? err.message : 'Resend send failed';
          this.logger.warn(`Resend network error: ${message}`);
          return { sent: false, error: message };
        }
      }

      await this.sleep(BASE_BACKOFF_MS * 2 ** attempt);
    }

    return { sent: false, error: 'Resend send exhausted retries' };
  }
}
