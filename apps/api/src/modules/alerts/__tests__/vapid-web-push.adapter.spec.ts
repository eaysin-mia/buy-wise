import { ConfigService } from '@nestjs/config';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { sendNotification } from 'web-push';
import type { ApiEnv } from '#infra/env.js';
import { VapidWebPushAdapter } from '../push/providers/vapid-web-push.adapter.js';

vi.mock('web-push', () => ({
  sendNotification: vi.fn(),
}));

function makeConfig(values: Partial<ApiEnv>): ConfigService<ApiEnv, true> {
  return new ConfigService<ApiEnv, true>(values);
}

const sampleSub = {
  id: '65f1a2b3c4d5e6f7a8b9c001',
  endpoint: 'https://fcm.googleapis.com/fcm/send/sample',
  keys: {
    p256dh: 'p256dh-key',
    auth: 'auth-key',
  },
};

const samplePayload = {
  title: 'Price dropped',
  body: 'Now 30,000 BDT',
  url: '/p/sony-wh1000xm5',
};

describe('VapidWebPushAdapter', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('reports unconfigured when VAPID keys are missing and returns FAILED', async () => {
    const adapter = new VapidWebPushAdapter(makeConfig({}));

    expect(adapter.isConfigured()).toBe(false);
    expect(adapter.getPublicKey()).toBeNull();

    const result = await adapter.send(sampleSub, samplePayload);
    expect(result).toEqual({
      outcome: 'FAILED',
      error: 'VAPID keys are not configured',
    });
  });

  it('returns SENT when webpush.sendNotification resolves', async () => {
    vi.mocked(sendNotification).mockResolvedValueOnce({
      statusCode: 201,
      body: '',
      headers: {},
    });

    const adapter = new VapidWebPushAdapter(
      makeConfig({
        VAPID_PUBLIC_KEY: 'pub-key',
        VAPID_PRIVATE_KEY: 'priv-key',
        VAPID_SUBJECT: 'mailto:alerts@buywise.local',
      }),
    );

    expect(adapter.isConfigured()).toBe(true);
    expect(adapter.getPublicKey()).toBe('pub-key');

    const result = await adapter.send(sampleSub, samplePayload);
    expect(result).toEqual({
      outcome: 'SENT',
      statusCode: 201,
    });
  });

  it('normalizes HTTP 410 and 404 to EXPIRED_410', async () => {
    vi.mocked(sendNotification).mockRejectedValueOnce({
      statusCode: 410,
      message: 'Gone',
    });

    const adapter = new VapidWebPushAdapter(
      makeConfig({
        VAPID_PUBLIC_KEY: 'pub-key',
        VAPID_PRIVATE_KEY: 'priv-key',
        VAPID_SUBJECT: 'mailto:alerts@buywise.local',
      }),
    );

    const result = await adapter.send(sampleSub, samplePayload);
    expect(result).toEqual({
      outcome: 'EXPIRED_410',
      statusCode: 410,
      error: 'Push subscription expired',
    });
  });

  it('normalizes other delivery errors to FAILED', async () => {
    vi.mocked(sendNotification).mockRejectedValueOnce(
      new Error('Network timeout'),
    );

    const adapter = new VapidWebPushAdapter(
      makeConfig({
        VAPID_PUBLIC_KEY: 'pub-key',
        VAPID_PRIVATE_KEY: 'priv-key',
        VAPID_SUBJECT: 'mailto:alerts@buywise.local',
      }),
    );

    const result = await adapter.send(sampleSub, samplePayload);
    expect(result).toEqual({
      outcome: 'FAILED',
      error: 'Network timeout',
    });
  });
});
