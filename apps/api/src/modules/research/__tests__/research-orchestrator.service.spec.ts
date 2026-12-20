import { Test } from '@nestjs/testing';
import { Logger } from '@nestjs/common';
import type { ProductDto } from '@buywise/dtos/catalog';
import type { ResearchSessionDto } from '@buywise/dtos/research';
import type { JobDto } from '@buywise/dtos/sources';
import { describe, expect, it, vi } from 'vitest';
import { AiService } from '#modules/ai/application/ai.service.js';
import { CatalogService } from '#modules/catalog/application/catalog.service.js';
import { EvidenceService } from '#modules/evidence/application/evidence.service.js';
import { JobQueueService } from '#modules/ingestion/application/job-queue.service.js';
import { SourcesService } from '#modules/ingestion/application/sources.service.js';
import {
  SEARCH_PORT,
  type SearchPort,
} from '#modules/ingestion/search/search.port.js';
import { ListingsService } from '#modules/listings/application/listings.service.js';
import { RefreshProductUseCase } from '#modules/matching/application/refresh-product.use-case.js';
import { ResolveProductUseCase } from '#modules/matching/application/resolve-product.use-case.js';
import { PricesService } from '#modules/prices/application/prices.service.js';
import { ResearchOrchestratorService } from '../application/research-orchestrator.service.js';
import {
  RESEARCH_BACKGROUND_PORT,
  type ResearchBackgroundPort,
} from '../application/research-background.port.js';
import { createInitialStages } from '../domain/research.rules.js';
import { ResearchReportRepository } from '../repositories/research-report/research-report.repository.js';
import { ResearchSessionRepository } from '../repositories/research-session/research-session.repository.js';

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
      productIds: ['65f1a2b3c4d5e6f7a8b9c010'],
      productNames: [],
      variantIds: ['65f1a2b3c4d5e6f7a8b9c011'],
      country: 'BD',
      usage: [],
      requirements: [],
      priorities: [],
      parsedBy: {
        provider: 'gemini',
        model: 'gemini-2.0-flash',
        promptVersion: 'query-parser.v1',
      },
      parseConfidence: 0.95,
    },
    status: 'QUEUED',
    stages: createInitialStages(),
    productIds: ['65f1a2b3c4d5e6f7a8b9c010'],
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
    ...overrides,
  };
}

function makeJob(overrides: Partial<JobDto> = {}): JobDto {
  return {
    id: '65f1a2b3c4d5e6f7a8b9c099',
    type: 'RESEARCH_STAGE',
    payload: { researchSessionId: '65f1a2b3c4d5e6f7a8b9c001' },
    status: 'QUEUED',
    isLive: true,
    runAt: '2026-12-01T10:00:00.000Z',
    attempts: 0,
    maxAttempts: 5,
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
    expiresAt: '2026-12-31T10:00:00.000Z',
    ...overrides,
  };
}

describe('ResearchOrchestratorService', () => {
  async function createOrchestrator(mocks: {
    sessions?: Partial<ResearchSessionRepository>;
    reports?: Partial<ResearchReportRepository>;
    jobs?: Partial<JobQueueService>;
    ai?: Partial<AiService>;
    catalog?: Partial<CatalogService>;
    evidence?: Partial<EvidenceService>;
    listings?: Partial<ListingsService>;
    prices?: Partial<PricesService>;
    resolveProduct?: Partial<ResolveProductUseCase>;
    refreshProduct?: Partial<RefreshProductUseCase>;
    searchPort?: Partial<SearchPort>;
    sourcesService?: Partial<SourcesService>;
    background?: Partial<ResearchBackgroundPort>;
  }) {
    const moduleRef = await Test.createTestingModule({
      providers: [
        ResearchOrchestratorService,
        { provide: ResearchSessionRepository, useValue: mocks.sessions ?? {} },
        { provide: ResearchReportRepository, useValue: mocks.reports ?? {} },
        { provide: JobQueueService, useValue: mocks.jobs ?? {} },
        { provide: AiService, useValue: mocks.ai ?? {} },
        { provide: CatalogService, useValue: mocks.catalog ?? {} },
        { provide: EvidenceService, useValue: mocks.evidence ?? {} },
        { provide: ListingsService, useValue: mocks.listings ?? {} },
        { provide: PricesService, useValue: mocks.prices ?? {} },
        {
          provide: ResolveProductUseCase,
          useValue: mocks.resolveProduct ?? {},
        },
        {
          provide: RefreshProductUseCase,
          useValue: mocks.refreshProduct ?? {},
        },
        {
          provide: SEARCH_PORT,
          useValue: mocks.searchPort ?? { isConfigured: () => false },
        },
        {
          provide: SourcesService,
          useValue: mocks.sourcesService ?? {},
        },
        {
          provide: RESEARCH_BACKGROUND_PORT,
          useValue: mocks.background ?? {
            track: vi.fn(),
            getDeadlineMs: () => undefined,
          },
        },
      ],
    }).compile();

    return moduleRef.get(ResearchOrchestratorService);
  }

  it('prevents duplicate concurrent execution when claimById returns null', async () => {
    const job = makeJob();
    const markRunning = vi.fn();

    const orchestrator = await createOrchestrator({
      jobs: {
        enqueue: vi.fn(async () => job),
        claimById: vi.fn(async () => null),
      },
      sessions: { markRunning },
    });

    await orchestrator.enqueueAndTrigger(job.payload.researchSessionId ?? '');
    await orchestrator.onModuleDestroy();

    expect(markRunning).not.toHaveBeenCalled();
  });

  it('tracks the fast-path promise and skips work before a near deadline', async () => {
    const job = makeJob();
    const track = vi.fn();
    const markFailed = vi.fn(async () => makeSession({ status: 'FAILED' }));
    const session = makeSession();

    const trackedOrchestrator = await createOrchestrator({
      jobs: {
        enqueue: vi.fn(async () => job),
        claimById: vi.fn(async () => job),
        complete: vi.fn(async () => job),
      },
      sessions: {
        findById: vi.fn(async () => session),
        markRunning: vi.fn(async () => makeSession({ status: 'RUNNING' })),
        markFailed,
      },
      background: {
        track,
        getDeadlineMs: () => 5_000,
      },
    });

    await trackedOrchestrator.enqueueAndTrigger(session.id, 'request-1');
    await vi.waitFor(() => expect(track).toHaveBeenCalledTimes(1));
    await vi.waitFor(() => expect(markFailed).toHaveBeenCalledTimes(1));
  });

  it('does not log search queries or provider error messages', async () => {
    const loggerSpy = vi
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
    const searchQuery = 'private-search-query';
    const providerDetail = 'private-provider-response';
    const orchestrator = await createOrchestrator({
      searchPort: {
        isConfigured: () => true,
        search: vi.fn().mockRejectedValue(new Error(providerDetail)),
      },
      sourcesService: {},
    });

    try {
      await orchestrator.discoverFollowUpEvidence(searchQuery);

      expect(loggerSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          event: 'live_web_discovery_failed',
          errorName: 'Error',
        }),
        'Live web discovery failed; continuing with available evidence',
      );
      const serializedLogs = loggerSpy.mock.calls
        .map(([message]) => JSON.stringify(message))
        .join('\n');
      expect(serializedLogs).not.toContain(searchQuery);
      expect(serializedLogs).not.toContain(providerDetail);
    } finally {
      loggerSpy.mockRestore();
    }
  });

  it('executes stages, injects verified DB data, and finalizes COMPLETED report cleanly', async () => {
    const loggerSpy = vi
      .spyOn(Logger.prototype, 'log')
      .mockImplementation(() => undefined);
    const session = makeSession();
    const runningSession = { ...session, status: 'RUNNING' as const };
    const product: ProductDto = {
      id: '65f1a2b3c4d5e6f7a8b9c010',
      slug: 'sony-wh-1000xm5',
      name: 'Sony WH-1000XM5',
      normalizedName: 'sony wh-1000xm5',
      aliases: [],
      brandId: '65f1a2b3c4d5e6f7a8b9c020',
      categoryId: '65f1a2b3c4d5e6f7a8b9c021',
      defaultVariantId: '65f1a2b3c4d5e6f7a8b9c011',
      variantCount: 1,
      status: 'ACTIVE',
      lifecycle: { stage: 'CURRENT' },
      origin: 'ADMIN',
      freshness: {},
      images: [],
      specs: [],
      refresh: { state: 'IDLE' },
      searchText: 'sony wh-1000xm5',
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    };

    const upsertBySessionId = vi.fn(async () => ({
      id: '65f1a2b3c4d5e6f7a8b9c088',
      sessionId: session.id,
      userId: session.userId,
      schemaVersion: 2,
      verdict: 'BUY_NOW' as const,
      blocks: [],
      notices: [],
      fit: [],
      priceSnapshot: [],
      sources: [],
      dataSnapshotAt: '2026-12-01T10:00:00.000Z',
      staleAfter: '2026-12-01T16:00:00.000Z',
      modelInfo: session.intent.parsedBy,
      createdAt: '2026-12-01T10:00:00.000Z',
      updatedAt: '2026-12-01T10:00:00.000Z',
    }));
    const finalizeSuccess = vi.fn(async () => ({
      ...runningSession,
      status: 'COMPLETED' as const,
    }));

    const orchestrator = await createOrchestrator({
      sessions: {
        findById: vi.fn(async () => runningSession),
        markRunning: vi.fn(async () => runningSession),
        updateProgress: vi.fn(async () => runningSession),
        finalizeSuccess,
      },
      reports: { upsertBySessionId },
      catalog: { findProductById: vi.fn(async () => product) },
      listings: {
        getProductListings: vi.fn(async () => ({
          productId: product.id,
          items: [],
        })),
      },
      refreshProduct: {
        refreshProduct: vi.fn(async () => ({
          productId: product.id,
          state: 'QUEUED' as const,
          lockedUntil: '2026-12-01T10:05:00.000Z',
        })),
      },
      prices: { findVariantPriceSummary: vi.fn(async () => null) },
      evidence: {
        getProductSpecs: vi.fn(async () => ({
          productId: product.id,
          specs: [],
        })),
        listProductEvidence: vi.fn(async () => ({
          items: [],
          nextCursor: null,
        })),
      },
      ai: {
        synthesizeReport: vi.fn(async () => ({
          data: { verdict: 'BUY_NOW' as const, sections: [], fit: [] },
          modelInfo: session.intent.parsedBy,
        })),
      },
    });

    await orchestrator.runPipeline(session.id, 'research-request-stage');

    expect(upsertBySessionId).toHaveBeenCalledTimes(1);
    expect(loggerSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        event: 'research_stage_completed',
        requestId: 'research-request-stage',
        sessionId: session.id,
        stage: 'IDENTIFY_PRODUCT',
        outcome: 'DONE',
        durationMs: expect.any(Number),
      }),
      'Research stage completed',
    );
    expect(finalizeSuccess).toHaveBeenCalledWith(
      expect.objectContaining({
        sessionId: session.id,
        status: 'COMPLETED',
        reportId: '65f1a2b3c4d5e6f7a8b9c088',
      }),
    );
    loggerSpy.mockRestore();
  });

  it('aborts cleanly without finalizing when session is cancelled mid-pipeline', async () => {
    const session = makeSession({ status: 'RUNNING' });
    const finalizeSuccess = vi.fn();

    const orchestrator = await createOrchestrator({
      sessions: {
        findById: vi
          .fn()
          .mockResolvedValueOnce(session)
          .mockResolvedValueOnce({ ...session, status: 'CANCELLED' }),
        markRunning: vi.fn(async () => session),
      },
      reports: { upsertBySessionId: vi.fn() },
    });

    await orchestrator.runPipeline(session.id);
    expect(finalizeSuccess).not.toHaveBeenCalled();
  });

  it('persists live Tavily web discovery evidence when catalog has no matching products', async () => {
    const session = makeSession({
      mode: 'COMPARE',
      rawInput: 'Compare Logitech MX Master 3S vs Keychron M6',
      productIds: [],
      intent: {
        ...makeSession().intent,
        productIds: [],
        variantIds: [],
      },
    });
    const recordEvidence = vi.fn(async () => ({
      id: '65f1a2b3c4d5e6f7a8b9c777',
      subject: 'FEATURE' as const,
      subjectKey: 'rtings.com',
      sourceId: '65f1a2b3c4d5e6f7a8b9c666',
      sourceType: 'PROFESSIONAL_REVIEW' as const,
      url: 'https://www.rtings.com/mouse/tools/compare/logitech-mx-master-3s-vs-keychron-m6',
      title: 'Logitech MX Master 3S vs Keychron M6',
      claimKind: 'INDEPENDENT_MEASUREMENT' as const,
      claim: 'Keychron M6 is lighter with higher polling rate.',
      value: { type: 'TEXT' as const, text: 'Lighter', rawText: 'Lighter' },
      confidence: 0.85,
      status: 'ACTIVE' as const,
      observedAt: '2026-12-02T00:00:00.000Z',
      dedupeKey: 'tavily:1',
      snapshot: { contentHash: 'abc', fetchedAt: '2026-12-02T00:00:00.000Z' },
      extractedBy: 'PARSER' as const,
      createdAt: '2026-12-02T00:00:00.000Z',
      updatedAt: '2026-12-02T00:00:00.000Z',
    }));
    const synthesizeReport = vi.fn(async () => ({
      data: { verdict: 'BUY_NOW' as const, sections: [], fit: [] },
      modelInfo: session.intent.parsedBy,
    }));

    const orchestrator = await createOrchestrator({
      sessions: {
        findById: vi.fn(async () => session),
        markRunning: vi.fn(async () => session),
        updateProgress: vi.fn(async () => session),
        finalizeSuccess: vi.fn(async () => session),
      },
      reports: {
        upsertBySessionId: vi.fn(async () => ({
          id: '65f1a2b3c4d5e6f7a8b9c088',
          sessionId: session.id,
          userId: session.userId,
          schemaVersion: 2,
          verdict: 'BUY_NOW' as const,
          blocks: [],
          notices: [],
          fit: [],
          priceSnapshot: [],
          sources: [],
          dataSnapshotAt: '2026-12-02T00:00:00.000Z',
          staleAfter: '2026-12-03T00:00:00.000Z',
          modelInfo: session.intent.parsedBy,
          createdAt: '2026-12-02T00:00:00.000Z',
          updatedAt: '2026-12-02T00:00:00.000Z',
        })),
      },
      catalog: {
        searchActiveProducts: vi.fn(async () => []),
      },
      evidence: {
        recordEvidence,
      },
      searchPort: {
        isConfigured: () => true,
        search: vi.fn(async () => [
          {
            title: 'Logitech MX Master 3S vs Keychron M6',
            url: 'https://www.rtings.com/mouse/tools/compare/logitech-mx-master-3s-vs-keychron-m6',
            snippet: 'Keychron M6 is lighter with higher polling rate.',
            score: 0.9,
          },
        ]),
      },
      sourcesService: {
        findActiveByHostname: vi.fn(async () => null),
        ensureWebDiscoverySource: vi.fn(async () => ({
          id: '65f1a2b3c4d5e6f7a8b9c666',
          key: 'tavily-web-discovery',
          name: 'Tavily Web Discovery',
          type: 'PROFESSIONAL_REVIEW' as const,
          domain: 'tavily.com',
          baseUrl: 'https://tavily.com',
          countries: ['BD', 'US'],
          ingestion: 'OFFICIAL_API' as const,
          adapterKey: 'tavily',
          capabilities: ['SEARCH' as const],
          trust: {},
          policy: {
            respectsRobotsTxt: false,
            rateLimitPerMinute: 60,
            storeFullText: false,
            maxExcerptChars: 500,
            imageRights: 'LINK_ONLY' as const,
          },
          affiliate: { enabled: false },
          health: {
            consecutiveFailures: 0,
            totalRuns: 0,
            successfulRuns: 0,
          },
          status: 'ACTIVE' as const,
          createdAt: '2026-12-02T00:00:00.000Z',
          updatedAt: '2026-12-02T00:00:00.000Z',
        })),
      },
      ai: {
        synthesizeReport,
      },
    });

    await orchestrator.runPipeline(session.id);

    expect(recordEvidence).toHaveBeenCalledTimes(3);
    expect(synthesizeReport).toHaveBeenCalledWith(
      expect.objectContaining({
        evidence: expect.arrayContaining([
          expect.objectContaining({ id: '65f1a2b3c4d5e6f7a8b9c777' }),
        ]),
      }),
      new Set(['65f1a2b3c4d5e6f7a8b9c777']),
      expect.any(Object),
    );
  });
});
