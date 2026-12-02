import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { RequestWithSession } from '#infra/auth/auth.decorators.js';
import { configureApp } from '#infra/http/configure-app.js';
import { HttpExceptionFilter } from '#infra/http/http-exception.filter.js';
import { AccountRequiredError } from '#modules/me/domain/me.errors.js';
import { AlertsService } from '../application/alerts.service.js';
import { PushSubscriptionsController } from '../push-subscriptions.controller.js';

describe('PushSubscriptionsController (HTTP pipeline)', () => {
  let app: NestExpressApplication;
  const mockService = {
    getVapidPublicKey: vi.fn(),
    listPushSubscriptions: vi.fn(),
    upsertPushSubscription: vi.fn(),
    deletePushSubscription: vi.fn(),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [PushSubscriptionsController],
      providers: [
        { provide: AlertsService, useValue: mockService },
        { provide: APP_FILTER, useClass: HttpExceptionFilter },
        {
          provide: APP_GUARD,
          useValue: {
            canActivate: (ctx: {
              switchToHttp: () => { getRequest: () => RequestWithSession };
            }) => {
              const req = ctx.switchToHttp().getRequest();
              const isAnon = req.headers['x-test-anon'] === 'true';
              req.authSession = {
                session: {
                  id: 'sess-1',
                  userId: 'user-1',
                  expiresAt: '2026-12-31T00:00:00.000Z',
                },
                user: {
                  id: 'user-1',
                  email: 'u@example.com',
                  emailVerified: true,
                  name: 'User',
                  isAnonymous: isAnon,
                },
              };
              return true;
            },
          },
        },
      ],
    }).compile();

    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app, { webOrigin: 'http://localhost:3000' });
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('returns VAPID public key from GET /v1/me/push-subscriptions/vapid-key', async () => {
    mockService.getVapidPublicKey.mockReturnValueOnce({
      configured: true,
      publicKey: 'pub-key-123',
    });

    const res = await request(app.getHttpServer()).get(
      '/v1/me/push-subscriptions/vapid-key',
    );

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      configured: true,
      publicKey: 'pub-key-123',
    });
  });

  it('rejects invalid push subscription body with 400 VALIDATION_ERROR', async () => {
    const res = await request(app.getHttpServer())
      .post('/v1/me/push-subscriptions')
      .send({ endpoint: 'not-a-url' });

    expect(res.status).toBe(400);
    expect(res.body.error?.code).toBe('VALIDATION_ERROR');
  });

  it('returns 201 on valid POST /v1/me/push-subscriptions and 403 for anonymous users', async () => {
    mockService.upsertPushSubscription.mockResolvedValueOnce({
      id: '65f1a2b3c4d5e6f7a8b9c001',
      userId: 'user-1',
      endpoint: 'https://push.example/sub/1',
      createdAt: '2026-12-01T00:00:00.000Z',
    });

    const okRes = await request(app.getHttpServer())
      .post('/v1/me/push-subscriptions')
      .send({
        endpoint: 'https://push.example/sub/1',
        keys: { p256dh: 'p256dh-key', auth: 'auth-key' },
      });

    expect(okRes.status).toBe(201);
    expect(okRes.body.id).toBe('65f1a2b3c4d5e6f7a8b9c001');

    mockService.upsertPushSubscription.mockRejectedValueOnce(
      new AccountRequiredError(),
    );

    const anonRes = await request(app.getHttpServer())
      .post('/v1/me/push-subscriptions')
      .set('x-test-anon', 'true')
      .send({
        endpoint: 'https://push.example/sub/1',
        keys: { p256dh: 'p256dh-key', auth: 'auth-key' },
      });

    expect(anonRes.status).toBe(403);
    expect(anonRes.body.error?.code).toBe('FORBIDDEN');
  });
});
