import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { RequestWithSession } from '#infra/auth/auth.decorators.js';
import { configureApp } from '#infra/http/configure-app.js';
import { HttpExceptionFilter } from '#infra/http/http-exception.filter.js';
import { AiQuotaExceededError } from '#modules/ai/domain/ai.errors.js';
import { ResearchActionService } from '../application/research-action.service.js';
import { ResearchService } from '../application/research.service.js';
import { ResearchReportNotFoundError } from '../domain/research.errors.js';
import { ResearchController } from '../research.controller.js';

describe('ResearchController (HTTP pipeline)', () => {
  let app: NestExpressApplication;
  const mockService = {
    createResearch: vi.fn(),
    clarifyResearch: vi.fn(),
    listHistory: vi.fn(),
    getSession: vi.fn(),
    cancelSession: vi.fn(),
    getReport: vi.fn(),
    regenerateReport: vi.fn(),
    listMessages: vi.fn(),
    postFollowUpMessage: vi.fn(),
    streamFollowUpMessage: vi.fn(),
    shareSession: vi.fn(),
    unshareSession: vi.fn(),
    deleteSession: vi.fn(),
    getSharedReport: vi.fn(),
  };

  const mockActionService = {
    confirmAction: vi.fn(),
    cancelAction: vi.fn(),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [ResearchController],
      providers: [
        { provide: ResearchService, useValue: mockService },
        {
          provide: ResearchActionService,
          useValue: mockActionService,
        },
        { provide: APP_FILTER, useClass: HttpExceptionFilter },
        {
          provide: APP_GUARD,
          useValue: {
            canActivate: (ctx: {
              switchToHttp: () => { getRequest: () => RequestWithSession };
            }) => {
              const req = ctx.switchToHttp().getRequest();
              const headerUser = req.headers['x-test-user-id'];
              if (typeof headerUser === 'string' && headerUser.length > 0) {
                req.authSession = {
                  session: {
                    id: 'sess-1',
                    userId: headerUser,
                    expiresAt: '2026-12-31T00:00:00.000Z',
                  },
                  user: {
                    id: headerUser,
                    email: 'u@example.com',
                    emailVerified: true,
                    name: 'User',
                    isAnonymous: false,
                  },
                };
              } else {
                req.authSession = null;
              }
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

  it('rejects POST /v1/research without Idempotency-Key with 400 VALIDATION_ERROR', async () => {
    const res = await request(app.getHttpServer())
      .post('/v1/research')
      .set('x-test-user-id', 'user-1')
      .send({
        rawInput: 'Sony WH-1000XM5',
        inputType: 'PRODUCT_NAME',
        mode: 'PRODUCT',
      });

    expect(res.status).toBe(400);
    expect(res.body.error?.code).toBe('VALIDATION_ERROR');
  });

  it('returns 202 on POST /v1/research with Idempotency-Key and translates quota 429 cleanly', async () => {
    mockService.createResearch.mockResolvedValueOnce({
      id: '65f1a2b3c4d5e6f7a8b9c001',
      status: 'QUEUED',
    });

    const okRes = await request(app.getHttpServer())
      .post('/v1/research')
      .set('x-test-user-id', 'user-1')
      .set('Idempotency-Key', 'req-abc-1')
      .send({
        rawInput: 'Sony WH-1000XM5',
        inputType: 'PRODUCT_NAME',
        mode: 'PRODUCT',
      });

    expect(okRes.status).toBe(202);
    expect(okRes.body).toEqual({
      id: '65f1a2b3c4d5e6f7a8b9c001',
      status: 'QUEUED',
    });

    mockService.createResearch.mockRejectedValueOnce(
      new AiQuotaExceededError('Daily research limit reached (20/day)'),
    );

    const quotaRes = await request(app.getHttpServer())
      .post('/v1/research')
      .set('x-test-user-id', 'user-1')
      .set('Idempotency-Key', 'req-abc-2')
      .send({
        rawInput: 'Sony WH-1000XM5',
        inputType: 'PRODUCT_NAME',
        mode: 'PRODUCT',
      });

    expect(quotaRes.status).toBe(429);
    expect(quotaRes.body.error?.code).toBe('AI_QUOTA_EXCEEDED');
  });

  it('logs only safe request correlation and timing metadata for research creation', async () => {
    const loggerSpy = vi
      .spyOn(Logger.prototype, 'log')
      .mockImplementation(() => undefined);
    const rawInput = 'private-research-query';
    const authorization = 'Bearer private-test-credential';
    mockService.createResearch.mockResolvedValueOnce({
      id: '65f1a2b3c4d5e6f7a8b9c001',
      status: 'QUEUED',
    });

    try {
      const res = await request(app.getHttpServer())
        .post('/v1/research')
        .set('x-test-user-id', 'user-1')
        .set('x-request-id', 'research-request-001')
        .set('Authorization', authorization)
        .set('Idempotency-Key', 'idem-privacy-test')
        .send({
          rawInput,
          inputType: 'PRODUCT_NAME',
          mode: 'PRODUCT',
        });

      expect(res.status).toBe(202);
      expect(mockService.createResearch).toHaveBeenLastCalledWith(
        expect.objectContaining({
          user: expect.objectContaining({ id: 'user-1' }),
        }),
        'idem-privacy-test',
        expect.objectContaining({ rawInput }),
        expect.any(Number),
        'research-request-001',
      );
      expect(loggerSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          event: 'research_request_completed',
          requestId: 'research-request-001',
          sessionId: '65f1a2b3c4d5e6f7a8b9c001',
          outcome: 'QUEUED',
          durationMs: expect.any(Number),
        }),
        'Research request completed',
      );

      const serializedLogs = loggerSpy.mock.calls
        .map(([message]) => JSON.stringify(message))
        .join('\n');
      expect(serializedLogs).not.toContain(rawInput);
      expect(serializedLogs).not.toContain(authorization);
    } finally {
      loggerSpy.mockRestore();
    }
  });

  it('matches public GET /v1/research/share/:token before GET :id and returns expected action/delete status codes', async () => {
    mockService.getSharedReport.mockResolvedValueOnce({
      id: '65f1a2b3c4d5e6f7a8b9c088',
      sessionId: '65f1a2b3c4d5e6f7a8b9c001',
      userId: 'user-1',
      schemaVersion: 2,
      verdict: 'BUY_NOW',
      blocks: [],
      notices: [],
      fit: [],
      priceSnapshot: [],
      sources: [],
      dataSnapshotAt: '2026-12-01T10:00:00.000Z',
      staleAfter: '2026-12-01T16:00:00.000Z',
      modelInfo: {
        provider: 'gemini',
        model: 'gemini-2.0-flash',
        promptVersion: 'research-synthesizer.v2',
      },
      createdAt: '2026-12-01T10:00:00.000Z',
      updatedAt: '2026-12-01T10:00:00.000Z',
    });

    const shared = await request(app.getHttpServer()).get(
      '/v1/research/share/public-token-1',
    );
    expect(shared.status).toBe(200);
    expect(shared.body.verdict).toBe('BUY_NOW');

    mockService.getSharedReport.mockRejectedValueOnce(
      new ResearchReportNotFoundError('missing'),
    );
    const revoked = await request(app.getHttpServer()).get(
      '/v1/research/share/missing',
    );
    expect(revoked.status).toBe(404);

    mockService.cancelSession.mockResolvedValueOnce({
      id: '65f1a2b3c4d5e6f7a8b9c001',
      status: 'CANCELLED',
    });
    const cancelled = await request(app.getHttpServer())
      .post('/v1/research/65f1a2b3c4d5e6f7a8b9c001/cancel')
      .set('x-test-user-id', 'user-1');
    expect(cancelled.status).toBe(200);

    mockService.postFollowUpMessage.mockResolvedValueOnce({
      userMessage: { id: 'm1' },
      assistantMessage: { id: 'm2' },
      answer: 'Verified answer',
      evidenceIds: [],
      claims: [],
    });
    const msg = await request(app.getHttpServer())
      .post('/v1/research/65f1a2b3c4d5e6f7a8b9c001/messages')
      .set('x-test-user-id', 'user-1')
      .send({ content: 'How is battery life?' });
    expect(msg.status).toBe(201);

    mockService.streamFollowUpMessage.mockImplementationOnce(
      async (params: { onDelta: (text: string) => void }) => {
        params.onDelta('Hello ');
        params.onDelta('world');
        return {
          userMessage: { id: 'm1' },
          assistantMessage: { id: 'm2' },
          answer: 'Hello world',
          evidenceIds: [],
          claims: [],
        };
      },
    );
    const streamRes = await request(app.getHttpServer())
      .post('/v1/research/65f1a2b3c4d5e6f7a8b9c001/messages/stream')
      .set('x-test-user-id', 'user-1')
      .send({ content: 'How is battery life?' });
    expect(streamRes.status).toBe(200);
    expect(streamRes.headers['content-type']).toContain('text/event-stream');
    expect(streamRes.text).toContain('"type":"delta","text":"Hello "');
    expect(streamRes.text).toContain('"type":"done"');

    mockService.deleteSession.mockResolvedValueOnce(undefined);
    const del = await request(app.getHttpServer())
      .delete('/v1/research/65f1a2b3c4d5e6f7a8b9c001')
      .set('x-test-user-id', 'user-1');
    expect(del.status).toBe(204);
  });

  it('validates Idempotency-Key header as string on POST /v1/research/:id/actions/confirm', async () => {
    const missingKey = await request(app.getHttpServer())
      .post('/v1/research/65f1a2b3c4d5e6f7a8b9c001/actions/confirm')
      .set('x-test-user-id', 'user-1')
      .send({
        messageId: '65f1a2b3c4d5e6f7a8b9c002',
        actionId: 'act-1',
      });
    expect(missingKey.status).toBe(400);

    mockActionService.confirmAction.mockResolvedValueOnce({
      message: { id: '65f1a2b3c4d5e6f7a8b9c002' },
      resultUrl: '/watchlist',
    });

    const ok = await request(app.getHttpServer())
      .post('/v1/research/65f1a2b3c4d5e6f7a8b9c001/actions/confirm')
      .set('x-test-user-id', 'user-1')
      .set('Idempotency-Key', 'idem-confirm-1')
      .send({
        messageId: '65f1a2b3c4d5e6f7a8b9c002',
        actionId: 'act-1',
      });
    expect(ok.status).toBe(200);
    expect(mockActionService.confirmAction).toHaveBeenCalledWith(
      expect.objectContaining({
        idempotencyKey: 'idem-confirm-1',
        sessionId: '65f1a2b3c4d5e6f7a8b9c001',
      }),
    );
  });
});
