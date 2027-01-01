import { ConfigService } from '@nestjs/config';
import { describe, expect, it, vi } from 'vitest';
import { type ApiEnv, validateEnv } from '#infra/env.js';
import { BrevoEmailAdapter } from '../brevo-email.adapter.js';
import { createEmailPort } from '../email.factory.js';
import {
  type ResendClientLike,
  ResendEmailAdapter,
} from '../resend-email.adapter.js';

function makeConfig(
  overrides: Partial<ApiEnv> = {},
): ConfigService<ApiEnv, true> {
  const parsed = validateEnv({
    NODE_ENV: 'test',
    BETTER_AUTH_SECRET: 'test-secret-at-least-32-characters-long',
    BETTER_AUTH_URL: 'https://buywise.example.com',
    WEB_ORIGIN: 'https://buywise.example.com',
    GOOGLE_CLIENT_ID: 'google-client-id',
    GOOGLE_CLIENT_SECRET: 'google-client-secret',
    INTERNAL_JOB_SECRET: 'test-internal-secret-at-least-32-characters-long',
    MONGODB_URI: 'mongodb+srv://user:pass@cluster.example.mongodb.net/buywise',
    EMAIL_PROVIDER: 'RESEND',
    EMAIL_FROM: 'BuyWise <noreply@mail.buywise.test>',
    ...overrides,
  });
  return new ConfigService<ApiEnv, true>(parsed);
}

class TestResendAdapter extends ResendEmailAdapter {
  constructor(
    config: ConfigService<ApiEnv, true>,
    private readonly mockClient: ResendClientLike,
  ) {
    super(config);
  }

  protected override createClient(): ResendClientLike {
    return this.mockClient;
  }

  protected override sleep(): Promise<void> {
    return Promise.resolve();
  }
}

describe('Email adapters & factory', () => {
  it('selects Resend or Brevo via createEmailPort()', () => {
    const resend = new ResendEmailAdapter(makeConfig());
    const brevo = new BrevoEmailAdapter(makeConfig());

    expect(
      createEmailPort(makeConfig({ EMAIL_PROVIDER: 'RESEND' }), resend, brevo),
    ).toBe(resend);
    expect(
      createEmailPort(makeConfig({ EMAIL_PROVIDER: 'BREVO' }), resend, brevo),
    ).toBe(brevo);
  });

  it('logs to console in non-production when RESEND_API_KEY is unset and fails in production', async () => {
    const devAdapter = new ResendEmailAdapter(
      makeConfig({ NODE_ENV: 'development', RESEND_API_KEY: undefined }),
    );
    await expect(
      devAdapter.send({
        toEmail: 'u@example.com',
        subject: 'Hello',
        textContent: 'Body',
      }),
    ).resolves.toEqual({ sent: true, providerMessageId: 'dev-console' });

    const prodAdapter = new ResendEmailAdapter(
      makeConfig({ NODE_ENV: 'production', RESEND_API_KEY: undefined }),
    );
    const prodRes = await prodAdapter.send({
      toEmail: 'u@example.com',
      subject: 'Hello',
      textContent: 'Body',
    });
    expect(prodRes.sent).toBe(false);
    expect(prodRes.error).toContain('RESEND_API_KEY');
  });

  it('forwards html, text, and idempotencyKey and retries transient 429/5xx errors', async () => {
    const sendMock = vi
      .fn()
      .mockResolvedValueOnce({
        data: null,
        error: {
          name: 'rate_limit_exceeded',
          message: 'Too many requests',
          statusCode: 429,
        },
      })
      .mockResolvedValueOnce({
        data: { id: 're_12345' },
        error: null,
      });

    const adapter = new TestResendAdapter(
      makeConfig({ RESEND_API_KEY: 're_test_key' }),
      { emails: { send: sendMock } },
    );

    const res = await adapter.send({
      toEmail: 'alice@example.com',
      toName: 'Alice',
      subject: 'Verify email',
      textContent: 'Click link',
      htmlContent: '<p>Click link</p>',
      idempotencyKey: 'verify-user-1',
    });

    expect(res).toEqual({ sent: true, providerMessageId: 're_12345' });
    expect(sendMock).toHaveBeenCalledTimes(2);
    expect(sendMock).toHaveBeenCalledWith(
      {
        from: 'BuyWise <noreply@mail.buywise.test>',
        to: ['Alice <alice@example.com>'],
        subject: 'Verify email',
        text: 'Click link',
        html: '<p>Click link</p>',
      },
      { idempotencyKey: 'verify-user-1' },
    );
  });

  it('does not retry non-429 4xx errors such as 403 or 422', async () => {
    const sendMock = vi.fn().mockResolvedValue({
      data: null,
      error: {
        name: 'validation_error',
        message: 'Domain is not verified',
        statusCode: 403,
      },
    });

    const adapter = new TestResendAdapter(
      makeConfig({ RESEND_API_KEY: 're_test_key' }),
      { emails: { send: sendMock } },
    );

    const res = await adapter.send({
      toEmail: 'alice@example.com',
      subject: 'Verify email',
      textContent: 'Click link',
    });

    expect(res.sent).toBe(false);
    expect(res.error).toContain('validation_error');
    expect(sendMock).toHaveBeenCalledTimes(1);
  });
});
