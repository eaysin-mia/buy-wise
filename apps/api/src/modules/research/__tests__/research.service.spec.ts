import { Test } from '@nestjs/testing';
import type { AuthSessionDto } from '@buywise/dtos/auth';
import type { EvidenceDto } from '@buywise/dtos/evidence';
import type {
  ResearchReportDto,
  ResearchSessionDto,
} from '@buywise/dtos/research';
import type { SourceDto } from '@buywise/dtos/sources';
import { describe, expect, it, vi } from 'vitest';
import {
  type TransactionContext,
  TransactionService,
} from '#infra/database/transaction.service.js';
import { AiService } from '#modules/ai/application/ai.service.js';
import { AiQuotaExceededError } from '#modules/ai/domain/ai.errors.js';
import { EvidenceService } from '#modules/evidence/application/evidence.service.js';
import { JobQueueService } from '#modules/ingestion/application/job-queue.service.js';
import { SourcesService } from '#modules/ingestion/application/sources.service.js';
import { ListingsService } from '#modules/listings/application/listings.service.js';
import { PricesService } from '#modules/prices/application/prices.service.js';
import { ResearchOrchestratorService } from '../application/research-orchestrator.service.js';
import { ResearchService } from '../application/research.service.js';
import {
  ResearchOwnershipError,
  ResearchReportNotFoundError,
} from '../domain/research.errors.js';
import { createInitialStages } from '../domain/research.rules.js';
import { ResearchMessageRepository } from '../repositories/research-message/research-message.repository.js';
import { ResearchReportRepository } from '../repositories/research-report/research-report.repository.js';
import { ResearchSessionRepository } from '../repositories/research-session/research-session.repository.js';

function makeAuthSession(id: string, isAnonymous = false): AuthSessionDto {
  return {
    user: {
      id,
      email: `${id}@example.com`,
      name: 'Test User',
      isAnonymous,
    },
    session: {
      id: `sess-${id}`,
      userId: id,
      expiresAt: '2026-12-31T00:00:00.000Z',
    },
  };
}

function makeSession(
  overrides: Partial<ResearchSessionDto> = {},
): ResearchSessionDto {
  return {
    id: '65f1a2b3c4d5e6f7a8b9c001',
    userId: 'user-1',
    mode: 'PRODUCT',
    inputType: 'PRODUCT_NAME',
    rawInput: 'Sony WH-1000XM5',
    isShared: false,
    intent: {
      brandIds: [],
      brandNames: [],
      productIds: [],
      productNames: [],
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
    status: 'QUEUED',
    stages: createInitialStages(),
    productIds: [],
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
    ...overrides,
  };
}

describe('ResearchService', () => {
  const fakeTx: TransactionContext = { __txBrand: 'TransactionContext' };

  async function buildService(mocks: {
    sessions?: Partial<ResearchSessionRepository>;
    reports?: Partial<ResearchReportRepository>;
    messages?: Partial<ResearchMessageRepository>;
    orchestrator?: Partial<ResearchOrchestratorService>;
    ai?: Partial<AiService>;
    evidence?: Partial<EvidenceService>;
    sources?: Partial<SourcesService>;
    listings?: Partial<ListingsService>;
    prices?: Partial<PricesService>;
    jobs?: Partial<JobQueueService>;
    tx?: Partial<TransactionService>;
  }) {
    const moduleRef = await Test.createTestingModule({
      providers: [
        ResearchService,
        { provide: ResearchSessionRepository, useValue: mocks.sessions ?? {} },
        { provide: ResearchReportRepository, useValue: mocks.reports ?? {} },
        { provide: ResearchMessageRepository, useValue: mocks.messages ?? {} },
        {
          provide: ResearchOrchestratorService,
          useValue: mocks.orchestrator ?? {},
        },
        {
          provide: AiService,
          useValue: mocks.ai ?? new AiService({} as never, {} as never),
        },
        { provide: EvidenceService, useValue: mocks.evidence ?? {} },
        { provide: SourcesService, useValue: mocks.sources ?? {} },
        { provide: ListingsService, useValue: mocks.listings ?? {} },
        { provide: PricesService, useValue: mocks.prices ?? {} },
        { provide: JobQueueService, useValue: mocks.jobs ?? {} },
        {
          provide: TransactionService,
          useValue: mocks.tx ?? {
            withTransaction: async <T>(
              fn: (tx: TransactionContext) => Promise<T>,
            ) => fn(fakeTx),
          },
        },
      ],
    }).compile();

    return moduleRef.get(ResearchService);
  }

  it('replays Idempotency-Key match within 24h without re-parsing or re-enqueuing', async () => {
    const cached = makeSession({ status: 'RUNNING' });
    const parseQuery = vi.fn();
    const enqueueAndTrigger = vi.fn();

    const service = await buildService({
      sessions: {
        findActiveIdempotencyMatch: vi.fn(async () => cached),
      },
      ai: { parseQuery },
      orchestrator: { enqueueAndTrigger },
    });

    const res = await service.createResearch(
      makeAuthSession('user-1', false),
      'idem-123',
      {
        rawInput: 'Sony WH-1000XM5',
        inputType: 'PRODUCT_NAME',
        mode: 'PRODUCT',
        country: 'BD',
        currency: 'BDT',
      },
    );

    expect(res).toEqual({ id: cached.id, status: 'RUNNING' });
    expect(parseQuery).not.toHaveBeenCalled();
    expect(enqueueAndTrigger).not.toHaveBeenCalled();
  });

  it('pauses ambiguous NATURAL_LANGUAGE without consuming quota until clarify submission', async () => {
    const clarifications = [
      { key: 'budget', question: 'Budget?', options: ['Budget', 'Mid-range'] },
    ];
    const pausedSession = makeSession({
      inputType: 'NATURAL_LANGUAGE',
      rawInput: 'best laptop',
      status: 'NEEDS_CLARIFICATION',
      clarifications,
    });
    const queuedSession = {
      ...pausedSession,
      status: 'QUEUED' as const,
    };

    const countQuotaChargesSince = vi.fn(async () => 0);
    const createWithIdempotency = vi.fn(async () => ({
      session: pausedSession,
      replayed: false,
    }));
    const transitionClarifiedToQueued = vi.fn(async () => queuedSession);
    const enqueueAndTrigger = vi.fn(async () => ({}) as never);
    const realAi = new AiService({} as never, {} as never);

    const service = await buildService({
      sessions: {
        findActiveIdempotencyMatch: vi.fn(async () => null),
        countQuotaChargesSince,
        createWithIdempotency,
        findById: vi.fn(async () => pausedSession),
        transitionClarifiedToQueued,
      },
      ai: {
        parseQuery: vi.fn(async () => ({
          data: {
            categoryText: null,
            brandNames: [],
            productNames: [],
            country: 'BD',
            usage: [],
            requirements: [],
            priorities: [],
            parseConfidence: 0.4,
          },
          modelInfo: pausedSession.intent.parsedBy,
        })),
        assertWithinQuota: realAi.assertWithinQuota.bind(realAi),
      },
      orchestrator: { enqueueAndTrigger },
    });

    const created = await service.createResearch(
      makeAuthSession('user-1', true),
      'idem-ambig',
      {
        rawInput: 'best laptop',
        inputType: 'NATURAL_LANGUAGE',
        mode: 'REQUIREMENTS',
        country: 'BD',
        currency: 'BDT',
      },
    );

    expect(created.status).toBe('NEEDS_CLARIFICATION');
    expect(created.clarifications?.length).toBeGreaterThanOrEqual(1);
    expect(countQuotaChargesSince).not.toHaveBeenCalled();
    expect(enqueueAndTrigger).not.toHaveBeenCalled();

    const clarified = await service.clarifyResearch(
      makeAuthSession('user-1', true),
      pausedSession.id,
      { answers: { budget: 'Mid-range' }, skip: false },
    );

    expect(clarified.status).toBe('QUEUED');
    expect(countQuotaChargesSince).toHaveBeenCalledTimes(1);
    expect(enqueueAndTrigger).toHaveBeenCalledWith(pausedSession.id);
  });

  it('rejects guest exceeding 5/hr quota with AiQuotaExceededError and enforces session ownership', async () => {
    const realAi = new AiService({} as never, {} as never);
    const service = await buildService({
      sessions: {
        findActiveIdempotencyMatch: vi.fn(async () => null),
        countQuotaChargesSince: vi.fn(async () => 5),
        findById: vi.fn(async () => makeSession({ userId: 'owner-1' })),
      },
      ai: {
        parseQuery: vi.fn(async () => ({
          data: {
            categoryText: 'headphones',
            brandNames: ['Sony'],
            productNames: ['WH-1000XM5'],
            country: 'BD',
            usage: [],
            requirements: [],
            priorities: [],
            parseConfidence: 0.95,
          },
          modelInfo: {
            provider: 'gemini',
            model: 'gemini-2.0-flash',
            promptVersion: 'query-parser.v1',
          },
        })),
        assertWithinQuota: realAi.assertWithinQuota.bind(realAi),
      },
    });

    await expect(
      service.createResearch(
        makeAuthSession('guest-1', true),
        'idem-over-quota',
        {
          rawInput: 'Sony WH-1000XM5',
          inputType: 'PRODUCT_NAME',
          mode: 'PRODUCT',
          country: 'BD',
          currency: 'BDT',
        },
      ),
    ).rejects.toThrow(AiQuotaExceededError);

    await expect(
      service.getSession(
        makeAuthSession('other-user'),
        '65f1a2b3c4d5e6f7a8b9c001',
      ),
    ).rejects.toThrow(ResearchOwnershipError);
  });

  it('hydrates report sources at read time, handles public share tokens, deletes sequentially in tx, and reaps stale sessions', async () => {
    const evId = '65f1a2b3c4d5e6f7a8b9c091';
    const srcId = '65f1a2b3c4d5e6f7a8b9c092';
    const session = makeSession({ isShared: true, shareToken: 'tok-123' });
    const report: ResearchReportDto = {
      id: '65f1a2b3c4d5e6f7a8b9c090',
      sessionId: session.id,
      userId: session.userId,
      schemaVersion: 2,
      verdict: 'BUY_NOW',
      blocks: [
        {
          type: 'summary',
          title: 'Summary',
          body: 'Summary',
          claims: [
            {
              text: '30h playback',
              support: 'SUPPORTED',
              claimKind: 'SOURCE_CLAIM',
              evidenceIds: [evId],
            },
          ],
        },
      ],
      notices: [],
      fit: [],
      priceSnapshot: [],
      sources: [],
      dataSnapshotAt: '2026-12-01T10:00:00.000Z',
      staleAfter: '2026-12-01T16:00:00.000Z',
      modelInfo: session.intent.parsedBy,
      createdAt: '2026-12-01T10:00:00.000Z',
      updatedAt: '2026-12-01T10:00:00.000Z',
    };

    const ev: EvidenceDto = {
      id: evId,
      subject: 'SPECIFICATION',
      productId: '65f1a2b3c4d5e6f7a8b9c011',
      sourceId: srcId,
      sourceType: 'MANUFACTURER',
      url: 'https://sony.com/xm5',
      claimKind: 'SOURCE_CLAIM',
      claim: '30h playback',
      confidence: 0.95,
      status: 'ACTIVE',
      observedAt: '2026-12-01T09:00:00.000Z',
      extractedBy: 'PARSER',
      dedupeKey: 'k-1',
      createdAt: '2026-12-01T09:00:00.000Z',
      updatedAt: '2026-12-01T09:00:00.000Z',
    };
    const src: SourceDto = {
      id: srcId,
      key: 'sony-official',
      name: 'Sony Official',
      type: 'MANUFACTURER',
      domain: 'sony.com',
      baseUrl: 'https://sony.com',
      countries: ['BD'],
      ingestion: 'WEB_PAGE',
      adapterKey: 'sony-official',
      capabilities: ['PRODUCT'],
      trust: {},
      policy: {
        respectsRobotsTxt: true,
        rateLimitPerMinute: 10,
        storeFullText: false,
        maxExcerptChars: 500,
        imageRights: 'LINK_ONLY',
      },
      affiliate: { enabled: false },
      status: 'ACTIVE',
      health: { consecutiveFailures: 0 },
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    };

    const callOrder: string[] = [];
    const reapStaleRunning = vi.fn(async () => 2);

    const service = await buildService({
      sessions: {
        findByShareToken: vi.fn(async (tok) =>
          tok === 'tok-123' ? session : null,
        ),
        findById: vi.fn(async () => session),
        deleteOwnedById: vi.fn(async () => {
          callOrder.push('session');
          return true;
        }),
        reapStaleRunning,
      },
      reports: {
        findBySessionId: vi.fn(async () => report),
        deleteBySessionId: vi.fn(async () => {
          callOrder.push('report');
          return 1;
        }),
      },
      messages: {
        deleteBySessionId: vi.fn(async () => {
          callOrder.push('messages');
          return 3;
        }),
      },
      evidence: { findEvidenceByIds: vi.fn(async () => [ev]) },
      sources: { findSourcesByIds: vi.fn(async () => [src]) },
      jobs: { cancelQueuedByDedupeKey: vi.fn(async () => 0) },
    });

    const shared = await service.getSharedReport('tok-123');
    expect(shared.sources).toHaveLength(1);
    expect(shared.sources[0]?.sourceName).toBe('Sony Official');

    await expect(service.getSharedReport('revoked')).rejects.toThrow(
      ResearchReportNotFoundError,
    );

    await service.deleteSession(makeAuthSession('user-1'), session.id);
    expect(callOrder).toEqual(['session', 'report', 'messages']);

    const fixedNow = Date.UTC(2026, 11, 1, 15, 0, 0);
    const reaped = await service.reapStaleSessions(fixedNow);
    expect(reaped).toBe(2);
    expect(reapStaleRunning).toHaveBeenCalledWith(
      new Date(fixedNow - 10 * 60 * 1000),
      new Date(fixedNow),
    );
  });

  it('completes meta-help queries immediately with META_HELP notice and skips orchestrator', async () => {
    const completedSession = makeSession({
      inputType: 'NATURAL_LANGUAGE',
      rawInput: 'How does BuyWise work?',
      status: 'COMPLETED',
    });
    const createWithIdempotency = vi.fn(async () => ({
      session: completedSession,
      replayed: false,
    }));
    const capturedNoticeCodes: string[] = [];
    const upsertBySessionId = vi.fn(
      async (input: { notices: readonly { code: string }[] }) => {
        capturedNoticeCodes.push(...input.notices.map((n) => n.code));
        return {} as never;
      },
    );
    const enqueueAndTrigger = vi.fn(async () => ({}) as never);
    const realAi = new AiService({} as never, {} as never);

    const service = await buildService({
      sessions: {
        findActiveIdempotencyMatch: vi.fn(async () => null),
        countQuotaChargesSince: vi.fn(async () => 0),
        createWithIdempotency,
      },
      reports: { upsertBySessionId },
      ai: {
        parseQuery: vi.fn(async () => ({
          data: {
            categoryText: null,
            brandNames: [],
            productNames: [],
            country: 'BD',
            usage: [],
            requirements: [],
            priorities: [],
            parseConfidence: 0.9,
            isMetaHelp: true,
          },
          modelInfo: completedSession.intent.parsedBy,
        })),
        assertWithinQuota: realAi.assertWithinQuota.bind(realAi),
      },
      orchestrator: { enqueueAndTrigger },
    });

    const created = await service.createResearch(
      makeAuthSession('user-1', false),
      'idem-meta',
      {
        rawInput: 'How does BuyWise work?',
        inputType: 'NATURAL_LANGUAGE',
        mode: 'PRODUCT',
        country: 'BD',
        currency: 'BDT',
      },
    );

    expect(created.status).toBe('COMPLETED');
    expect(enqueueAndTrigger).not.toHaveBeenCalled();
    expect(upsertBySessionId).toHaveBeenCalledTimes(1);
    expect(capturedNoticeCodes).toContain('META_HELP');
  });

  it('streams grounded follow-up deltas and persists user/assistant messages', async () => {
    const session = makeSession({ status: 'COMPLETED' });
    const report: ResearchReportDto = {
      id: 'rep-1',
      sessionId: session.id,
      userId: session.userId,
      schemaVersion: 2,
      verdict: 'BUY_NOW',
      blocks: [],
      fit: [],
      notices: [],
      priceSnapshot: [],
      sources: [],
      dataSnapshotAt: '2026-12-01T10:00:00.000Z',
      modelInfo: session.intent.parsedBy,
      staleAfter: '2026-12-02T00:00:00.000Z',
      createdAt: '2026-12-01T10:00:00.000Z',
      updatedAt: '2026-12-01T10:00:00.000Z',
    };
    const createMessage = vi.fn(
      async (input: {
        sessionId: string;
        userId: string;
        role: 'USER' | 'ASSISTANT';
        content: string;
        evidenceIds: string[];
      }) => ({
        id: input.role === 'USER' ? 'msg-u' : 'msg-a',
        sessionId: input.sessionId,
        userId: input.userId,
        role: input.role,
        content: input.content,
        evidenceIds: input.evidenceIds,
        createdAt: '2026-12-01T10:01:00.000Z',
      }),
    );

    const service = await buildService({
      sessions: { findById: vi.fn(async () => session) },
      reports: { findBySessionId: vi.fn(async () => report) },
      messages: {
        listBySession: vi.fn(async () => ({ items: [], nextCursor: null })),
        create: createMessage,
      },
      evidence: { findEvidenceByIds: vi.fn(async () => []) },
      ai: {
        async *streamFollowUpAnswer() {
          yield 'Battery ';
          yield 'lasts 30h.';
        },
      },
    });

    const deltas: string[] = [];
    const controller = new AbortController();
    const result = await service.streamFollowUpMessage({
      authSession: makeAuthSession('user-1'),
      sessionId: session.id,
      dto: { content: 'How is battery life?' },
      signal: controller.signal,
      onDelta: (delta) => {
        deltas.push(delta);
      },
    });

    expect(deltas).toEqual(['Battery ', 'lasts 30h.']);
    expect(result?.answer).toBe('Battery lasts 30h.');
    expect(createMessage).toHaveBeenCalledTimes(2);
  });
});
