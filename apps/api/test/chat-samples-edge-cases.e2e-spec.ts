import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import type { AuthSessionDto } from '@buywise/dtos/auth';
import type { EvidenceDto } from '@buywise/dtos/evidence';
import type {
  ResearchReportDto,
  ResearchSessionDto,
} from '@buywise/dtos/research';
import type { SourceDto } from '@buywise/dtos/sources';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { TransactionService } from '#infra/database/transaction.service.js';
import { HttpExceptionFilter } from '#infra/http/http-exception.filter.js';
import { configureApp } from '#infra/http/configure-app.js';
import { AiService } from '#modules/ai/application/ai.service.js';
import {
  type GenerateArgs,
  type GenerateResult,
  LLM_FALLBACK_PORT,
  LLM_PRIMARY_PORT,
  type LlmPort,
} from '#modules/ai/llm/llm.port.js';
import { LlmRouterService } from '#modules/ai/llm/llm.router.js';
import { EmbeddingRepository } from '#modules/ai/repositories/embedding.repository.js';
import { EvidenceService } from '#modules/evidence/application/evidence.service.js';
import { JobQueueService } from '#modules/ingestion/application/job-queue.service.js';
import { SourcesService } from '#modules/ingestion/application/sources.service.js';
import { ListingsService } from '#modules/listings/application/listings.service.js';
import { PricesService } from '#modules/prices/application/prices.service.js';
import { ResearchOrchestratorService } from '#modules/research/application/research-orchestrator.service.js';
import { ResearchService } from '#modules/research/application/research.service.js';
import {
  buildReportBlocks,
  computeReportNotices,
} from '#modules/research/domain/research.rules.js';
import { ResearchMessageRepository } from '#modules/research/repositories/research-message/research-message.repository.js';
import { ResearchReportRepository } from '#modules/research/repositories/research-report/research-report.repository.js';
import { ResearchSessionRepository } from '#modules/research/repositories/research-session/research-session.repository.js';
import { ResearchController } from '#modules/research/research.controller.js';

interface RequestWithSession {
  authSession?: AuthSessionDto;
}

const SESSION_OUT_OF_SCOPE_ID = '65f1a2b3c4d5e6f7a8b9d001';
const SESSION_CLARIFY_ID = '65f1a2b3c4d5e6f7a8b9d002';
const SESSION_DEPENDS_ID = '65f1a2b3c4d5e6f7a8b9d003';
const PRODUCT_ID = '65f1a2b3c4d5e6f7a8b9d010';
const EVIDENCE_ID = '65f1a2b3c4d5e6f7a8b9d020';
const SOURCE_ID = '65f1a2b3c4d5e6f7a8b9d030';

describe('Chat Samples & Edge Cases HTTP Endpoints (E2E)', () => {
  let app: NestExpressApplication;
  const sessions = new Map<string, ResearchSessionDto>();
  const reports = new Map<string, ResearchReportDto>();
  const enqueueAndTrigger = vi.fn().mockResolvedValue(undefined);
  let idCounter = 1;

  beforeAll(async () => {
    const nowIso = '2026-12-03T01:40:00.000Z';

    const ev: EvidenceDto = {
      id: EVIDENCE_ID,
      subject: 'PRICE',
      subjectKey: 'emi',
      sourceId: SOURCE_ID,
      sourceType: 'PROFESSIONAL_REVIEW',
      url: 'https://www.techradar.com/pro/dell-ultrasharp-usb-c-hub-monitor-review',
      title: 'TechRadar Review',
      claimKind: 'INDEPENDENT_MEASUREMENT',
      claim: 'Dazzle lists cash price BDT 29,977 and EMI from BDT 2,791/mo.',
      value: {
        type: 'TEXT',
        text: 'Cash BDT 29,977, EMI BDT 2,791/mo',
        rawText: 'Cash BDT 29,977, EMI BDT 2,791/mo',
      },
      confidence: 0.9,
      status: 'ACTIVE',
      observedAt: nowIso,
      snapshot: { contentHash: 'a'.repeat(64), fetchedAt: nowIso },
      extractedBy: 'PARSER',
      dedupeKey: 'e2e-emi-ev-1',
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const source: SourceDto = {
      id: SOURCE_ID,
      key: 'web-techradar-com',
      name: 'TechRadar',
      type: 'PROFESSIONAL_REVIEW',
      domain: 'techradar.com',
      baseUrl: 'https://www.techradar.com',
      countries: ['US', 'BD'],
      ingestion: 'OFFICIAL_API',
      adapterKey: 'tavily',
      capabilities: ['SEARCH', 'REVIEWS'],
      trust: { SPECIFICATION: 0.85 },
      policy: {
        respectsRobotsTxt: false,
        rateLimitPerMinute: 60,
        storeFullText: false,
        maxExcerptChars: 500,
        imageRights: 'LINK_ONLY',
      },
      affiliate: { enabled: false },
      monetization: 'AFFILIATE',
      health: { consecutiveFailures: 0 },
      status: 'ACTIVE',
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const dependsNotices = computeReportNotices({
      rawInput: 'Should I wait for sale? Is it original?',
      listings: [],
      priceSummaries: [],
      evidence: [ev],
      requirements: [],
      fit: [],
      partialSourcesCount: 1,
    });
    const dependsBlocks = buildReportBlocks({
      verdict: 'DEPENDS',
      condition: {
        text: 'Depends on whether you need single-cable 90W Thunderbolt 4.',
        support: 'SUPPORTED',
        claimKind: 'INDEPENDENT_MEASUREMENT',
        evidenceIds: [EVIDENCE_ID],
      },
      sections: [],
      fit: [],
      notices: dependsNotices,
    });

    sessions.set(SESSION_DEPENDS_ID, {
      id: SESSION_DEPENDS_ID,
      userId: 'user-e2e-1',
      mode: 'COMPARE',
      inputType: 'NATURAL_LANGUAGE',
      rawInput: 'Dell U2724D vs U2724DE',
      isShared: false,
      intent: {
        categoryText: 'monitor',
        brandIds: [],
        brandNames: ['Dell'],
        productIds: [],
        productNames: ['Dell U2724D', 'Dell U2724DE'],
        variantIds: [],
        country: 'BD',
        usage: [],
        requirements: [],
        priorities: [],
        parsedBy: {
          provider: 'gemini',
          model: 'gemini-2.0-flash',
          promptVersion: 'query-parser.v1',
        },
        parseConfidence: 0.9,
      },
      status: 'COMPLETED',
      stages: [],
      productIds: [PRODUCT_ID],
      feedback: [],
      reportId: '65f1a2b3c4d5e6f7a8b9d050',
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    reports.set(SESSION_DEPENDS_ID, {
      id: '65f1a2b3c4d5e6f7a8b9d050',
      sessionId: SESSION_DEPENDS_ID,
      userId: 'user-e2e-1',
      schemaVersion: 2,
      verdict: 'DEPENDS',
      blocks: dependsBlocks,
      notices: dependsNotices,
      fit: [],
      priceSnapshot: [],
      sources: [],
      dataSnapshotAt: nowIso,
      staleAfter: '2026-12-31T00:00:00.000Z',
      modelInfo: {
        provider: 'gemini',
        model: 'gemini-2.0-flash',
        promptVersion: 'research-synthesizer.v1',
      },
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    const mockPrimaryLlm: LlmPort = {
      name: 'gemini',
      isConfigured: () => true,
      async generate<T>(args: GenerateArgs<T>): Promise<GenerateResult<T>> {
        if (args.promptVersion === 'query-parser.v1') {
          const rawInput = (args.input as { rawInput: string }).rawInput;
          const isOutOfScope = rawInput.toLowerCase().includes('assignment');
          return {
            data: args.schema.parse({
              categoryText: isOutOfScope ? null : 'phone',
              brandNames: [],
              productNames: [],
              country: 'BD',
              usage: [],
              requirements: [],
              priorities: [],
              parseConfidence: isOutOfScope ? 0.95 : 0.35,
              isOutOfScope,
            }),
            modelInfo: {
              provider: 'gemini',
              model: 'gemini-2.0-flash',
              promptVersion: 'query-parser.v1',
            },
          };
        }

        return {
          data: args.schema.parse({
            answer:
              'Not financial advice. 12-month EMI at BDT 2,791 totals BDT 33,492.',
            evidenceIds: [EVIDENCE_ID],
            claims: [
              {
                text: '12-month EMI totals BDT 33,492 vs BDT 29,977 cash.',
                support: 'SUPPORTED',
                claimKind: 'AI_DERIVED',
                evidenceIds: [EVIDENCE_ID],
              },
            ],
          }),
          modelInfo: {
            provider: 'gemini',
            model: 'gemini-2.0-flash',
            promptVersion: 'follow-up.v1',
          },
        };
      },
      async embed() {
        return [];
      },
    };

    const mockSessionRepo = {
      findActiveIdempotencyMatch: vi.fn().mockResolvedValue(null),
      countQuotaChargesSince: vi.fn().mockResolvedValue(0),
      findById: vi.fn(async (id: string) => sessions.get(id) ?? null),
      createWithIdempotency: vi.fn(
        async (input: {
          userId: string;
          mode: ResearchSessionDto['mode'];
          inputType: ResearchSessionDto['inputType'];
          rawInput: string;
          intent: ResearchSessionDto['intent'];
          status: ResearchSessionDto['status'];
          clarifications?: ResearchSessionDto['clarifications'];
          stages: ResearchSessionDto['stages'];
          productIds: string[];
        }) => {
          const id = input.intent.isOutOfScope
            ? SESSION_OUT_OF_SCOPE_ID
            : input.status === 'NEEDS_CLARIFICATION'
              ? SESSION_CLARIFY_ID
              : `65f1a2b3c4d5e6f7a8b9d09${idCounter++}`;
          const created: ResearchSessionDto = {
            id,
            userId: input.userId,
            mode: input.mode,
            inputType: input.inputType,
            rawInput: input.rawInput,
            isShared: false,
            intent: input.intent,
            status: input.status,
            ...(input.clarifications
              ? { clarifications: input.clarifications }
              : {}),
            stages: input.stages,
            productIds: input.productIds,
            feedback: [],
            createdAt: nowIso,
            updatedAt: nowIso,
          };
          sessions.set(id, created);
          return { session: created, replayed: false };
        },
      ),
      transitionClarifiedToQueued: vi.fn(
        async (input: {
          sessionId: string;
          intent: ResearchSessionDto['intent'];
          clarifications: ResearchSessionDto['clarifications'];
        }) => {
          const existing = sessions.get(input.sessionId);
          if (!existing) return null;
          const updated: ResearchSessionDto = {
            ...existing,
            status: 'QUEUED',
            intent: input.intent,
            clarifications: input.clarifications,
          };
          sessions.set(input.sessionId, updated);
          return updated;
        },
      ),
      upsertFeedback: vi.fn(
        async (
          sessionId: string,
          _userId: string,
          productId: string,
          action: 'NOT_INTERESTED' | 'MORE_LIKE_THIS',
        ) => {
          const existing = sessions.get(sessionId);
          if (!existing) return null;
          const updated: ResearchSessionDto = {
            ...existing,
            feedback: [
              ...(existing.feedback ?? []).filter(
                (f) => f.productId !== productId,
              ),
              { productId, action, createdAt: nowIso },
            ],
          };
          sessions.set(sessionId, updated);
          return updated;
        },
      ),
    };

    const mockReportRepo = {
      findBySessionId: vi.fn(
        async (sessionId: string) => reports.get(sessionId) ?? null,
      ),
      upsertBySessionId: vi.fn(
        async (input: {
          sessionId: string;
          userId: string;
          schemaVersion: number;
          verdict: ResearchReportDto['verdict'];
          blocks: ResearchReportDto['blocks'];
          notices: ResearchReportDto['notices'];
          fit: ResearchReportDto['fit'];
          priceSnapshot: ResearchReportDto['priceSnapshot'];
          dataSnapshotAt: Date;
          staleAfter: Date;
          modelInfo: ResearchReportDto['modelInfo'];
        }) => {
          const report: ResearchReportDto = {
            id: '65f1a2b3c4d5e6f7a8b9d060',
            sessionId: input.sessionId,
            userId: input.userId,
            schemaVersion: input.schemaVersion,
            verdict: input.verdict,
            blocks: input.blocks,
            notices: input.notices,
            fit: input.fit,
            priceSnapshot: input.priceSnapshot,
            sources: [],
            dataSnapshotAt: input.dataSnapshotAt.toISOString(),
            staleAfter: input.staleAfter.toISOString(),
            modelInfo: input.modelInfo,
            createdAt: nowIso,
            updatedAt: nowIso,
          };
          reports.set(input.sessionId, report);
          return report;
        },
      ),
    };

    const mockMessageRepo = {
      listBySession: vi.fn().mockResolvedValue({ items: [], hasMore: false }),
      create: vi.fn(
        async (input: {
          sessionId: string;
          userId: string;
          role: 'USER' | 'ASSISTANT';
          content: string;
          evidenceIds: string[];
          modelInfo?: ResearchReportDto['modelInfo'];
        }) => ({
          id: `65f1a2b3c4d5e6f7a8b9d08${idCounter++}`,
          sessionId: input.sessionId,
          userId: input.userId,
          role: input.role,
          content: input.content,
          evidenceIds: input.evidenceIds,
          ...(input.modelInfo ? { modelInfo: input.modelInfo } : {}),
          createdAt: nowIso,
        }),
      ),
    };

    const moduleRef = await Test.createTestingModule({
      controllers: [ResearchController],
      providers: [
        ResearchService,
        AiService,
        LlmRouterService,
        {
          provide: TransactionService,
          useValue: {
            withTransaction: async <T>(fn: (tx: unknown) => Promise<T>) =>
              fn(undefined),
          },
        },
        { provide: EmbeddingRepository, useValue: {} },
        { provide: LLM_PRIMARY_PORT, useValue: mockPrimaryLlm },
        { provide: LLM_FALLBACK_PORT, useValue: mockPrimaryLlm },
        { provide: ResearchSessionRepository, useValue: mockSessionRepo },
        { provide: ResearchReportRepository, useValue: mockReportRepo },
        { provide: ResearchMessageRepository, useValue: mockMessageRepo },
        {
          provide: ResearchOrchestratorService,
          useValue: { enqueueAndTrigger, runPipeline: vi.fn() },
        },
        {
          provide: EvidenceService,
          useValue: {
            findEvidenceByIds: vi.fn().mockResolvedValue([ev]),
            listProductEvidence: vi.fn().mockResolvedValue({ items: [ev] }),
          },
        },
        {
          provide: SourcesService,
          useValue: { findSourcesByIds: vi.fn().mockResolvedValue([source]) },
        },
        {
          provide: ListingsService,
          useValue: {
            getProductListings: vi.fn().mockResolvedValue({ items: [] }),
          },
        },
        {
          provide: PricesService,
          useValue: {
            findVariantPriceSummary: vi.fn().mockResolvedValue(null),
          },
        },
        { provide: JobQueueService, useValue: {} },
        { provide: APP_FILTER, useClass: HttpExceptionFilter },
        {
          provide: APP_GUARD,
          useValue: {
            canActivate: (ctx: {
              switchToHttp: () => { getRequest: () => RequestWithSession };
            }) => {
              const req = ctx.switchToHttp().getRequest();
              req.authSession = {
                session: {
                  id: 'sess-e2e-1',
                  userId: 'user-e2e-1',
                  expiresAt: '2026-12-31T00:00:00.000Z',
                },
                user: {
                  id: 'user-e2e-1',
                  email: 'e2e@example.com',
                  emailVerified: true,
                  name: 'E2E User',
                  isAnonymous: false,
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

  it('POST /v1/research fast-gates OUT_OF_SCOPE with 200 COMPLETED and zero quota/enqueue', async () => {
    const res = await request(app.getHttpServer())
      .post('/v1/research')
      .set('Idempotency-Key', 'idem-out-of-scope-1')
      .send({
        rawInput: 'Write my English assignment about climate change',
        inputType: 'NATURAL_LANGUAGE',
        mode: 'REQUIREMENTS',
        country: 'BD',
        currency: 'BDT',
      });

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('COMPLETED');
    expect(res.body.report.notices[0]?.code).toBe('OUT_OF_SCOPE');
    expect(res.body.report.blocks[0]?.type).toBe('notice');
    expect(enqueueAndTrigger).not.toHaveBeenCalled();
  });

  it('POST /v1/research returns 202 NEEDS_CLARIFICATION for "best phone?" and transitions on /clarify', async () => {
    const createRes = await request(app.getHttpServer())
      .post('/v1/research')
      .set('Idempotency-Key', 'idem-clarify-1')
      .send({
        rawInput: 'best phone?',
        inputType: 'NATURAL_LANGUAGE',
        mode: 'REQUIREMENTS',
        country: 'BD',
        currency: 'BDT',
      });

    expect(createRes.status).toBe(202);
    expect(createRes.body.status).toBe('NEEDS_CLARIFICATION');
    expect(createRes.body.clarifications.length).toBeGreaterThan(0);

    const clarifyRes = await request(app.getHttpServer())
      .post(`/v1/research/${SESSION_CLARIFY_ID}/clarify`)
      .send({ skip: true });

    expect(clarifyRes.status).toBe(202);
    expect(clarifyRes.body.status).toBe('QUEUED');
    expect(enqueueAndTrigger).toHaveBeenCalledWith(SESSION_CLARIFY_ID);
  });

  it('GET /v1/research/:id/report returns v2 DEPENDS verdict, notices, and monetization sources without sections', async () => {
    const res = await request(app.getHttpServer()).get(
      `/v1/research/${SESSION_DEPENDS_ID}/report`,
    );

    expect(res.status).toBe(200);
    expect(res.body.schemaVersion).toBe(2);
    expect(res.body.verdict).toBe('DEPENDS');
    expect(res.body.sections).toBeUndefined();
    expect(res.body.notices.map((n: { code: string }) => n.code)).toEqual(
      expect.arrayContaining([
        'PRICES_UNDATED',
        'SOURCE_PARTIAL',
        'CANNOT_PREDICT',
        'CANNOT_VERIFY',
        'THIN_EVIDENCE',
      ]),
    );
    expect(res.body.sources[0]?.monetization).toBe('AFFILIATE');
  });

  it('POST /v1/research/:id/feedback records steering feedback and rejects invalid actions with 400', async () => {
    const okRes = await request(app.getHttpServer())
      .post(`/v1/research/${SESSION_DEPENDS_ID}/feedback`)
      .send({ productId: PRODUCT_ID, action: 'NOT_INTERESTED' });

    expect(okRes.status).toBe(200);
    expect(okRes.body.feedback).toHaveLength(1);
    expect(okRes.body.feedback[0]?.action).toBe('NOT_INTERESTED');

    const badRes = await request(app.getHttpServer())
      .post(`/v1/research/${SESSION_DEPENDS_ID}/feedback`)
      .send({ productId: PRODUCT_ID, action: 'INVALID_ACTION' });

    expect(badRes.status).toBe(400);
  });

  it('POST /v1/research/:id/messages answers EMI follow-up with AI_DERIVED claim', async () => {
    const res = await request(app.getHttpServer())
      .post(`/v1/research/${SESSION_DEPENDS_ID}/messages`)
      .send({ content: 'Can I take EMI on this?' });

    expect(res.status).toBe(201);
    expect(res.body.claims[0]?.claimKind).toBe('AI_DERIVED');
    expect(res.body.evidenceIds).toEqual([EVIDENCE_ID]);
  });
});
