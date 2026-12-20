import { createHash } from 'node:crypto';
import {
  Inject,
  Injectable,
  Logger,
  Optional,
  type OnModuleDestroy,
} from '@nestjs/common';
import type { ClaimKind } from '@buywise/dtos';
import type { IngestionErrorCode } from '@buywise/dtos';
import type {
  AlternativeCandidateInputDto,
  AlternativeEngineOutputDto,
  ModelInfoDto,
  PricePosition,
  ProductRelationshipType,
  ResearchSynthesizerInputDto,
  ReviewAnalysisDto,
  ReviewExcerptInputDto,
} from '@buywise/dtos/ai';
import type { ProductDto, ResolvedSpecDto } from '@buywise/dtos/catalog';
import type { EvidenceDto } from '@buywise/dtos/evidence';
import type { PublicListingItemDto } from '@buywise/dtos/listings';
import type { VariantPriceSummaryDto } from '@buywise/dtos/prices';
import type {
  ResearchSessionDto,
  ResearchSessionIntentDto,
  ResearchStage,
  ResearchStageCountsDto,
  ResearchStageStateDto,
} from '@buywise/dtos/research';
import type { JobDto } from '@buywise/dtos/sources';
import { SafeFetcher } from '#infra/safe-fetcher.service.js';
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
import { IngestUrlUseCase } from '#modules/matching/application/ingest-url.use-case.js';
import { PricesService } from '#modules/prices/application/prices.service.js';
import {
  buildClarificationsForQuery,
  buildReportBlocks,
  buildVerifiedNumbersMap,
  computeReportNotices,
  getPipelineModeConfig,
  isWithinFreshness,
  PRICE_FRESHNESS_MS,
  REPORT_SCHEMA_VERSION,
  REPORT_STALE_WINDOW_MS,
  toPriceSnapshotItems,
} from '../domain/research.rules.js';
import { ResearchReportRepository } from '../repositories/research-report/research-report.repository.js';
import { ResearchSessionRepository } from '../repositories/research-session/research-session.repository.js';
import {
  RESEARCH_BACKGROUND_PORT,
  type ResearchBackgroundPort,
} from './research-background.port.js';

const FAST_PATH_LEASE_MS = 60_000;
const NOISY_DISCOVERY_DOMAINS = [
  'youtube.com',
  'linkedin.com',
  'facebook.com',
  'instagram.com',
  'tiktok.com',
  'pinterest.com',
  'note.com',
];

interface StageExecutionResult {
  readonly skipped?: boolean;
  readonly counts?: ResearchStageCountsDto;
}

interface StageRunOptions {
  readonly fatal?: boolean;
}

interface AiStageResult<T> {
  readonly data: T;
  readonly modelInfo: ModelInfoDto;
}

interface ResearchPipelineContext {
  readonly sessionId: string;
  readonly requestId?: string;
  readonly deadlineAtMs?: number;
  readonly session: ResearchSessionDto;
  readonly currency: string;
  readonly stages: ResearchStageStateDto[];
  partialFailure: boolean;
  readonly products: ProductDto[];
  readonly targetVariantIds: Set<string>;
  readonly listings: PublicListingItemDto[];
  readonly priceSummaries: VariantPriceSummaryDto[];
  readonly evidenceById: Map<string, EvidenceDto>;
  readonly specsByProductId: Map<string, ResolvedSpecDto[]>;
  reviewAnalysis: AiStageResult<ReviewAnalysisDto> | null;
  alternativeAnalysis: AiStageResult<AlternativeEngineOutputDto> | null;
}

@Injectable()
export class ResearchOrchestratorService implements OnModuleDestroy {
  private readonly logger = new Logger(ResearchOrchestratorService.name);
  private readonly inFlight = new Set<Promise<void>>();
  private shuttingDown = false;

  constructor(
    private readonly sessions: ResearchSessionRepository,
    private readonly reports: ResearchReportRepository,
    private readonly jobs: JobQueueService,
    private readonly ai: AiService,
    private readonly catalog: CatalogService,
    private readonly evidence: EvidenceService,
    private readonly listings: ListingsService,
    private readonly prices: PricesService,
    private readonly resolveProductUseCase: ResolveProductUseCase,
    private readonly refreshProductUseCase: RefreshProductUseCase,
    @Optional()
    @Inject(SEARCH_PORT)
    private readonly searchPort?: SearchPort,
    @Optional()
    @Inject(RESEARCH_BACKGROUND_PORT)
    private readonly background?: ResearchBackgroundPort,
    @Optional() private readonly sourcesService?: SourcesService,
    @Optional() private readonly ingestUrlUseCase?: IngestUrlUseCase,
    @Optional() private readonly safeFetcher?: SafeFetcher,
  ) {}

  async onModuleDestroy(): Promise<void> {
    this.shuttingDown = true;
    await Promise.allSettled(this.inFlight);
  }

  async enqueueAndTrigger(
    sessionId: string,
    requestId?: string,
  ): Promise<JobDto> {
    const job = await this.jobs.enqueue({
      type: 'RESEARCH_STAGE',
      payload: { researchSessionId: sessionId },
      dedupeKey: `research:${sessionId}`,
    });

    if (!this.shuttingDown) {
      const task = this.launchFastPath(sessionId, job.id, requestId).finally(
        () => this.inFlight.delete(task),
      );
      this.inFlight.add(task);
      this.background?.track(task);
    }

    return job;
  }

  async executeQueuedJob(job: JobDto, requestId?: string): Promise<void> {
    const sessionId = job.payload.researchSessionId;
    if (!sessionId) {
      this.logger.warn(
        { jobId: job.id },
        'RESEARCH_STAGE job missing payload.researchSessionId',
      );
      return;
    }
    await this.runPipeline(sessionId, requestId);
  }

  async runPipeline(sessionId: string, requestId?: string): Promise<void> {
    const session = await this.sessions.findById(sessionId);
    if (!session || session.status === 'CANCELLED') {
      return;
    }

    const startedSession = await this.sessions.markRunning(
      sessionId,
      new Date(),
    );
    if (!startedSession || startedSession.status === 'CANCELLED') {
      return;
    }

    let activeSession = startedSession;
    const defaultCurrency =
      activeSession.intent.budget?.currency ??
      (activeSession.intent.country === 'BD' ? 'BDT' : 'USD');

    if (
      activeSession.intent.parsedBy.provider === 'system' &&
      activeSession.intent.parsedBy.promptVersion === 'pending'
    ) {
      const parsed = await this.ai.parseQuery({
        rawInput: activeSession.rawInput,
        country: activeSession.intent.country,
        currency: defaultCurrency,
      });

      const attachedProductIds = activeSession.productIds;
      const isMetaHelp =
        Boolean(parsed.data.isMetaHelp) && attachedProductIds.length === 0;
      const isOutOfScope =
        !isMetaHelp &&
        Boolean(parsed.data.isOutOfScope) &&
        attachedProductIds.length === 0;
      const skipPipeline = isMetaHelp || isOutOfScope;

      const mergedRequirements = [
        ...parsed.data.requirements,
        ...activeSession.intent.requirements,
      ].slice(0, 20);

      const mergedIntent: ResearchSessionIntentDto = {
        ...activeSession.intent,
        categoryText: parsed.data.categoryText,
        brandNames: parsed.data.brandNames,
        productNames: parsed.data.productNames,
        ...(parsed.data.budget ? { budget: parsed.data.budget } : {}),
        usage: parsed.data.usage,
        requirements: mergedRequirements,
        priorities: parsed.data.priorities,
        parsedBy: parsed.modelInfo,
        parseConfidence: parsed.data.parseConfidence,
        ...(isOutOfScope ? { isOutOfScope: true } : {}),
      };

      const nowMs = Date.now();
      const now = new Date(nowMs);

      if (isMetaHelp) {
        const metaHelpNotice = {
          code: 'META_HELP' as const,
          message:
            'BuyWise is an evidence-grounded shopping research assistant. Ask about any product, price in Bangladesh, side-by-side comparison, or budget recommendation.',
        };
        const report = await this.reports.upsertBySessionId({
          sessionId: activeSession.id,
          userId: activeSession.userId,
          schemaVersion: REPORT_SCHEMA_VERSION,
          verdict: 'DEPENDS',
          notices: [metaHelpNotice],
          blocks: [
            { type: 'notice', ...metaHelpNotice },
            {
              type: 'summary',
              title: 'How BuyWise Works',
              claims: [
                {
                  text: '1. Understands your query (product name, comparison, or budget/requirements in English, Bangla, or Banglish) and asks 1–3 quick clarifications only when needed.',
                  support: 'SUPPORTED',
                  claimKind: 'SYSTEM_OBSERVATION',
                  evidenceIds: [],
                },
                {
                  text: '2. Searches trusted Bangladeshi retailers (Star Tech, Ryans, TechLand BD, Pickaboo, Gadget & Gear, etc.), independent reviews, and community feedback.',
                  support: 'SUPPORTED',
                  claimKind: 'SYSTEM_OBSERVATION',
                  evidenceIds: [],
                },
                {
                  text: '3. Synthesizes an evidence-cited buying report where every price and claim links back to verified sources—then lets you ask follow-up questions.',
                  support: 'SUPPORTED',
                  claimKind: 'SYSTEM_OBSERVATION',
                  evidenceIds: [],
                },
              ],
            },
            {
              type: 'followups',
              suggestions: [
                'Compare Logitech MX Master 3S vs Keychron M6',
                'Best 27-inch 1440p monitor for coding and design',
                '30000 takar moddhe valo phone suggest koro',
              ],
            },
          ],
          fit: [],
          priceSnapshot: [],
          dataSnapshotAt: now,
          staleAfter: new Date(nowMs + REPORT_STALE_WINDOW_MS),
          modelInfo: parsed.modelInfo,
        });
        await this.sessions.completeEarlyWithReport({
          sessionId: activeSession.id,
          intent: mergedIntent,
          reportId: report.id,
          completedAt: now,
        });
        return;
      }

      if (isOutOfScope) {
        const outOfScopeNotice = {
          code: 'OUT_OF_SCOPE' as const,
          message:
            'This request is outside BuyWise’s shopping research scope. Try asking about products, prices, specs, or alternatives.',
        };
        const report = await this.reports.upsertBySessionId({
          sessionId: activeSession.id,
          userId: activeSession.userId,
          schemaVersion: REPORT_SCHEMA_VERSION,
          verdict: 'INSUFFICIENT_DATA',
          notices: [outOfScopeNotice],
          blocks: [{ type: 'notice', ...outOfScopeNotice }],
          fit: [],
          priceSnapshot: [],
          dataSnapshotAt: now,
          staleAfter: new Date(nowMs + REPORT_STALE_WINDOW_MS),
          modelInfo: parsed.modelInfo,
        });
        await this.sessions.completeEarlyWithReport({
          sessionId: activeSession.id,
          intent: mergedIntent,
          reportId: report.id,
          completedAt: now,
        });
        return;
      }

      const clarifications = skipPipeline
        ? []
        : buildClarificationsForQuery({
            inputType: activeSession.inputType,
            rawInput: activeSession.rawInput,
            parsedIntent: parsed.data,
            attachedProductIds,
            explicitRequirements: activeSession.intent.requirements,
          });

      if (clarifications.length > 0) {
        await this.sessions.transitionToNeedsClarification({
          sessionId: activeSession.id,
          intent: mergedIntent,
          clarifications,
        });
        return;
      }

      const updated = await this.sessions.updateParsedIntent(
        activeSession.id,
        mergedIntent,
      );
      if (updated) {
        activeSession = updated;
      }
    }

    const currency =
      activeSession.intent.budget?.currency ??
      (activeSession.intent.country === 'BD' ? 'BDT' : 'USD');

    const remainingDeadlineMs = this.background?.getDeadlineMs();
    const ctx: ResearchPipelineContext = {
      sessionId,
      ...(requestId ? { requestId } : {}),
      ...(remainingDeadlineMs !== undefined
        ? { deadlineAtMs: Date.now() + remainingDeadlineMs }
        : {}),
      session: activeSession,
      currency,
      stages: activeSession.stages.map((s) => ({ ...s })),
      partialFailure: false,
      products: [],
      targetVariantIds: new Set<string>(startedSession.intent.variantIds),
      listings: [],
      priceSummaries: [],
      evidenceById: new Map<string, EvidenceDto>(),
      specsByProductId: new Map<string, ResolvedSpecDto[]>(),
      reviewAnalysis: null,
      alternativeAnalysis: null,
    };

    if (
      !(await this.runStage(ctx, 'IDENTIFY_PRODUCT', () =>
        this.identifyProducts(ctx),
      ))
    ) {
      return;
    }
    if (
      !(await this.runStage(ctx, 'FIND_SELLERS', () =>
        this.collectListings(ctx),
      ))
    ) {
      return;
    }
    if (
      !(await this.runStage(ctx, 'COLLECT_PRICES', () =>
        this.collectPriceSummaries(ctx),
      ))
    ) {
      return;
    }
    if (
      !(await this.runStage(ctx, 'COLLECT_SPECS', () =>
        this.collectSpecsAndEvidence(ctx),
      ))
    ) {
      return;
    }

    if (ctx.products.length > 0 && ctx.listings.length === 0) {
      const listingsRes = await this.collectListings(ctx);
      const pricesRes = await this.collectPriceSummaries(ctx);
      this.markStageFromResult(ctx, 'IDENTIFY_PRODUCT', {
        skipped: false,
        counts: { products: ctx.products.length },
      });
      this.markStageFromResult(ctx, 'FIND_SELLERS', listingsRes);
      this.markStageFromResult(ctx, 'COLLECT_PRICES', pricesRes);
    } else if (ctx.evidenceById.size > 0) {
      const allWebEvidence = [...ctx.evidenceById.values()];
      const webRetailerCount = allWebEvidence.filter(
        (ev) =>
          ev.sourceType === 'RETAILER' ||
          ev.sourceType === 'OFFICIAL_RETAILER' ||
          ev.sourceType === 'PRICE_AGGREGATOR' ||
          ev.sourceType === 'MARKETPLACE',
      ).length;
      const webPriceCount = allWebEvidence.filter(
        (ev) => ev.subject === 'PRICE',
      ).length;
      if (webRetailerCount > 0) {
        this.markStageFromResult(ctx, 'FIND_SELLERS', {
          skipped: false,
          counts: { listings: webRetailerCount },
        });
      }
      if (webPriceCount > 0) {
        this.markStageFromResult(ctx, 'COLLECT_PRICES', {
          skipped: false,
          counts: { summaries: webPriceCount },
        });
      }
    }

    const modeConfig = getPipelineModeConfig(ctx.session.mode);
    const reviewExcerpts = modeConfig.runReviews
      ? this.buildReviewExcerpts(ctx.evidenceById)
      : [];
    if (
      !(await this.runStage(ctx, 'COLLECT_REVIEWS', async () => ({
        skipped: !modeConfig.runReviews || reviewExcerpts.length === 0,
        counts: { reviews: reviewExcerpts.length },
      })))
    ) {
      return;
    }

    if (
      !(await this.runStage(ctx, 'COLLECT_COMMUNITY', async () => {
        if (!modeConfig.runCommunity) {
          return { skipped: true, counts: { posts: 0 } };
        }
        let communityCount = [...ctx.evidenceById.values()].filter(
          (ev) => ev.claimKind === 'COMMUNITY_OPINION',
        ).length;
        if (communityCount === 0 && this.searchPort?.isConfigured()) {
          await this.collectLiveWebEvidence(ctx, {
            query: `${ctx.session.rawInput} reddit review`,
            limit: 4,
            forcedClaimKind: 'COMMUNITY_OPINION',
          });
          communityCount = [...ctx.evidenceById.values()].filter(
            (ev) => ev.claimKind === 'COMMUNITY_OPINION',
          ).length;
        }
        return {
          skipped: communityCount === 0,
          counts: { posts: communityCount },
        };
      }))
    ) {
      return;
    }

    const validEvidenceIds = new Set(ctx.evidenceById.keys());
    const [altOk, analyzeOk] = await Promise.all([
      this.runStage(ctx, 'FIND_ALTERNATIVES', () =>
        modeConfig.runAlternatives
          ? this.analyzeAlternatives(ctx, validEvidenceIds)
          : Promise.resolve({ skipped: true, counts: { candidates: 0 } }),
      ),
      this.runStage(ctx, 'ANALYZE', () =>
        modeConfig.runReviews
          ? this.analyzeReviews(ctx, reviewExcerpts, validEvidenceIds)
          : Promise.resolve({ skipped: true, counts: { themes: 0 } }),
      ),
    ]);
    if (!altOk || !analyzeOk) {
      return;
    }

    await this.runStage(
      ctx,
      'BUILD_REPORT',
      () => this.buildAndPersistReport(ctx, validEvidenceIds),
      { fatal: true },
    );
  }

  private async launchFastPath(
    sessionId: string,
    jobId: string,
    requestId?: string,
  ): Promise<void> {
    const claimed = await this.jobs.claimById({
      jobId,
      workerId: `fastpath-${process.pid}`,
      leaseMs: FAST_PATH_LEASE_MS,
    });
    if (!claimed) {
      return;
    }

    try {
      await this.runPipeline(sessionId, requestId);
      await this.jobs.complete(claimed.id);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : String(err);
      this.logger.warn(
        { sessionId, jobId: claimed.id, error: errorMessage },
        'Fast-path research pipeline failed; scheduled backoff retry',
      );
      await this.jobs.failWithBackoff({
        jobId: claimed.id,
        errorMessage,
        attempts: claimed.attempts,
        maxAttempts: claimed.maxAttempts,
      });
    }
  }

  private async isCancelled(sessionId: string): Promise<boolean> {
    if (this.shuttingDown) {
      return true;
    }
    const current = await this.sessions.findById(sessionId);
    return !current || current.status === 'CANCELLED';
  }

  private async runStage(
    ctx: ResearchPipelineContext,
    key: ResearchStage,
    work: () => Promise<StageExecutionResult>,
    opts?: StageRunOptions,
  ): Promise<boolean> {
    if (await this.isCancelled(ctx.sessionId)) {
      return false;
    }

    const startedAtMs = Date.now();
    if (
      ctx.deadlineAtMs !== undefined &&
      ctx.deadlineAtMs - Date.now() < 10_000
    ) {
      const stage = ctx.stages.find((s) => s.key === key);
      if (stage) {
        stage.status = 'FAILED';
        stage.finishedAt = new Date().toISOString();
        stage.error = {
          code:
            key === 'ANALYZE' || key === 'BUILD_REPORT'
              ? 'AI_FAILED'
              : 'FETCH_FAILED',
          message: 'Research execution budget is insufficient',
        };
      }
      await this.sessions.markFailed({
        sessionId: ctx.sessionId,
        stages: ctx.stages,
        code:
          key === 'ANALYZE' || key === 'BUILD_REPORT'
            ? 'AI_FAILED'
            : 'FETCH_FAILED',
        message: 'Research execution budget is insufficient',
        completedAt: new Date(),
      });
      this.logger.warn(
        {
          event: 'research_execution_budget_exhausted',
          ...(ctx.requestId ? { requestId: ctx.requestId } : {}),
          sessionId: ctx.sessionId,
          stage: key,
          remainingMs: Math.max(0, ctx.deadlineAtMs - Date.now()),
        },
        'Research execution budget is insufficient',
      );
      return false;
    }
    const stage = ctx.stages.find((s) => s.key === key);
    if (stage) {
      stage.status = 'RUNNING';
      stage.startedAt = new Date().toISOString();
    }
    await this.sessions.updateProgress({
      sessionId: ctx.sessionId,
      stages: ctx.stages,
      productIds: ctx.products.map((p) => p.id),
    });

    try {
      const result = await work();
      if (stage) {
        stage.status = result.skipped ? 'SKIPPED' : 'DONE';
        stage.finishedAt = new Date().toISOString();
        if (result.counts) {
          stage.counts = result.counts;
        }
      }
      await this.sessions.updateProgress({
        sessionId: ctx.sessionId,
        stages: ctx.stages,
        productIds: ctx.products.map((p) => p.id),
      });
      this.logger.log(
        {
          event: 'research_stage_completed',
          ...(ctx.requestId ? { requestId: ctx.requestId } : {}),
          sessionId: ctx.sessionId,
          stage: key,
          outcome: result.skipped ? 'SKIPPED' : 'DONE',
          durationMs: Math.round(Date.now() - startedAtMs),
        },
        'Research stage completed',
      );
      return true;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const code: IngestionErrorCode =
        key === 'ANALYZE' || key === 'BUILD_REPORT'
          ? 'AI_FAILED'
          : 'FETCH_FAILED';
      if (stage) {
        stage.status = 'FAILED';
        stage.finishedAt = new Date().toISOString();
        stage.error = { code, message: message.slice(0, 500) };
      }
      ctx.partialFailure = true;
      if (opts?.fatal) {
        await this.sessions.markFailed({
          sessionId: ctx.sessionId,
          stages: ctx.stages,
          code,
          message,
          completedAt: new Date(),
        });
        this.logger.warn(
          {
            event: 'research_stage_completed',
            ...(ctx.requestId ? { requestId: ctx.requestId } : {}),
            sessionId: ctx.sessionId,
            stage: key,
            outcome: 'FAILED',
            durationMs: Math.round(Date.now() - startedAtMs),
            errorName: err instanceof Error ? err.name : 'UnknownError',
          },
          'Research stage failed',
        );
        throw err;
      }
      await this.sessions.updateProgress({
        sessionId: ctx.sessionId,
        stages: ctx.stages,
        productIds: ctx.products.map((p) => p.id),
      });
      this.logger.warn(
        {
          event: 'research_stage_completed',
          ...(ctx.requestId ? { requestId: ctx.requestId } : {}),
          sessionId: ctx.sessionId,
          stage: key,
          outcome: 'FAILED',
          durationMs: Math.round(Date.now() - startedAtMs),
          errorName: err instanceof Error ? err.name : 'UnknownError',
        },
        'Research stage failed',
      );
      return true;
    }
  }

  private async identifyProducts(
    ctx: ResearchPipelineContext,
  ): Promise<StageExecutionResult> {
    const candidateIds = new Set<string>([
      ...ctx.session.productIds,
      ...ctx.session.intent.productIds,
    ]);

    if (candidateIds.size === 0) {
      if (ctx.session.inputType === 'URL') {
        const resolved = await this.resolveProductUseCase.resolveProduct({
          input: ctx.session.rawInput,
          inputType: 'URL',
          country: ctx.session.intent.country,
          currency: ctx.currency,
        });
        if (resolved.productId) {
          candidateIds.add(resolved.productId);
        }
        for (const cid of resolved.candidates) {
          candidateIds.add(cid);
        }
      } else {
        const hasSpecificProducts = ctx.session.intent.productNames.length > 0;
        const queries = hasSpecificProducts
          ? [...ctx.session.intent.productNames]
          : [
              ...ctx.session.intent.brandNames,
              ...(ctx.session.intent.categoryText
                ? [ctx.session.intent.categoryText]
                : []),
              ctx.session.rawInput,
            ];
        for (const query of queries) {
          if (!query.trim()) continue;
          const found = await this.catalog.searchActiveProducts(query, 5);
          const requiredTokens = hasSpecificProducts
            ? query
                .toLowerCase()
                .split(/\W+/)
                .filter((t) => t.length >= 2)
            : [];
          for (const product of found) {
            if (requiredTokens.length > 0) {
              const haystack = `${product.name} ${product.slug}`.toLowerCase();
              const matchesModel = requiredTokens.every((t) =>
                haystack.includes(t),
              );
              if (!matchesModel) continue;
            }
            candidateIds.add(product.id);
            if (candidateIds.size >= 5) break;
          }
          if (candidateIds.size >= 5) break;
        }
      }
    }

    const hasSpecificProducts =
      ctx.session.intent.productNames.length > 0 ||
      ctx.session.productIds.length > 0 ||
      ctx.session.intent.productIds.length > 0;
    const budgetMaxMinor = ctx.session.intent.budget?.maxMinor;

    for (const productId of [...candidateIds].slice(0, 20)) {
      const product = await this.catalog.findProductById(productId);
      if (!product || product.status !== 'ACTIVE') continue;

      if (
        !hasSpecificProducts &&
        budgetMaxMinor !== undefined &&
        product.defaultVariantId
      ) {
        const summary = await this.prices.findVariantPriceSummary({
          variantId: product.defaultVariantId,
          country: ctx.session.intent.country,
          currency: ctx.currency,
          condition: 'NEW',
        });
        const knownMinMinor =
          summary?.currentLowest?.priceMinor ?? summary?.allTime.lowestMinor;
        if (
          knownMinMinor !== undefined &&
          knownMinMinor > budgetMaxMinor * 1.25
        ) {
          continue;
        }
      }

      ctx.products.push(product);
      if (product.defaultVariantId) {
        ctx.targetVariantIds.add(product.defaultVariantId);
      }
    }

    return {
      skipped: ctx.products.length === 0,
      counts: { products: ctx.products.length },
    };
  }

  private async collectListings(
    ctx: ResearchPipelineContext,
  ): Promise<StageExecutionResult> {
    if (ctx.products.length === 0) {
      return { skipped: true, counts: { listings: 0 } };
    }
    const nowMs = Date.now();
    for (const product of ctx.products) {
      const res = await this.listings.getProductListings(product.id, {
        country: ctx.session.intent.country,
        sort: 'price',
      });
      ctx.listings.push(...res.items);

      const latestObserved = res.items
        .map((item) => item.lastCheckedAt)
        .sort()
        .at(-1);
      if (!isWithinFreshness(latestObserved, PRICE_FRESHNESS_MS, nowMs)) {
        try {
          await this.refreshProductUseCase.refreshProduct(product.id);
        } catch (refreshErr) {
          this.logger.warn(
            {
              productId: product.id,
              error:
                refreshErr instanceof Error
                  ? refreshErr.message
                  : String(refreshErr),
            },
            'Non-fatal stale listing refresh enqueue failed',
          );
        }
      }
    }
    return { counts: { listings: ctx.listings.length } };
  }

  private async collectPriceSummaries(
    ctx: ResearchPipelineContext,
  ): Promise<StageExecutionResult> {
    if (ctx.targetVariantIds.size === 0) {
      return { skipped: true, counts: { summaries: 0 } };
    }
    for (const variantId of [...ctx.targetVariantIds].slice(0, 20)) {
      const summary = await this.prices.findVariantPriceSummary({
        variantId,
        country: ctx.session.intent.country,
        currency: ctx.currency,
        condition: 'NEW',
      });
      if (summary) {
        ctx.priceSummaries.push(summary);
      }
    }
    return {
      skipped: ctx.priceSummaries.length === 0 && ctx.listings.length === 0,
      counts: { summaries: ctx.priceSummaries.length },
    };
  }

  private async collectSpecsAndEvidence(
    ctx: ResearchPipelineContext,
  ): Promise<StageExecutionResult> {
    for (const product of ctx.products) {
      const specRes = await this.evidence.getProductSpecs(product.id, {});
      ctx.specsByProductId.set(product.id, specRes.specs);

      const evPage = await this.evidence.listProductEvidence(product.id, {
        limit: 50,
      });
      for (const ev of evPage.items) {
        ctx.evidenceById.set(ev.id, ev);
      }
    }

    if (ctx.evidenceById.size === 0 && this.searchPort?.isConfigured()) {
      const namedProducts =
        ctx.session.intent.productNames.length > 0
          ? ctx.session.intent.productNames.slice(0, 4)
          : ctx.products.length > 0
            ? ctx.products.slice(0, 4).map((p) => p.name)
            : [];

      const country = ctx.session.intent.country;
      const trustedRetailers =
        this.sourcesService?.getTrustedRetailerDomains?.(country) ?? [];

      const searchTasks: Promise<void>[] = [];
      if (namedProducts.length > 0) {
        for (const name of namedProducts) {
          if (trustedRetailers.length > 0) {
            searchTasks.push(
              this.collectLiveWebEvidence(ctx, {
                query: `${name} price`,
                limit: 5,
                includeDomains: [...trustedRetailers],
                searchDepth: 'advanced',
              }),
            );
          }
          searchTasks.push(
            this.collectLiveWebEvidence(ctx, {
              query:
                country === 'BD'
                  ? `${name} price in Bangladesh specs review`
                  : `${name} price specs review ${country}`,
              limit: 4,
              excludeDomains: NOISY_DISCOVERY_DOMAINS,
              searchDepth: 'advanced',
            }),
          );
        }
      } else {
        if (trustedRetailers.length > 0) {
          const categorySubject =
            ctx.session.intent.categoryText ?? ctx.session.rawInput;
          searchTasks.push(
            this.collectLiveWebEvidence(ctx, {
              query: `${categorySubject} price`,
              limit: 5,
              includeDomains: [...trustedRetailers],
              searchDepth: 'advanced',
            }),
          );
        }
        searchTasks.push(
          this.collectLiveWebEvidence(ctx, {
            query:
              country === 'BD'
                ? `${ctx.session.rawInput} Bangladesh`
                : `${ctx.session.rawInput} ${country}`,
            limit: 5,
            excludeDomains: NOISY_DISCOVERY_DOMAINS,
            searchDepth: 'advanced',
          }),
        );
      }

      searchTasks.push(
        this.collectLiveWebEvidence(ctx, {
          query: ctx.session.rawInput,
          limit: 5,
          excludeDomains: NOISY_DISCOVERY_DOMAINS,
          searchDepth: 'advanced',
        }),
      );

      await Promise.all(searchTasks);

      for (const product of ctx.products) {
        const specRes = await this.evidence.getProductSpecs(product.id, {});
        ctx.specsByProductId.set(product.id, specRes.specs);

        const evPage = await this.evidence.listProductEvidence(product.id, {
          limit: 50,
        });
        for (const ev of evPage.items) {
          ctx.evidenceById.set(ev.id, ev);
        }
      }
    }

    return {
      skipped: ctx.evidenceById.size === 0,
      counts: { evidence: ctx.evidenceById.size },
    };
  }

  private async isUrlReachable(
    url: string,
    hostname: string,
  ): Promise<boolean> {
    if (!this.safeFetcher) return true;
    try {
      const res = await this.safeFetcher.fetch(url, {
        method: 'GET',
        allowedHosts: [hostname],
        respectsRobotsTxt: false,
        timeoutMs: 4_000,
        maxBytes: 2 * 1024 * 1024,
      });
      return res.status >= 200 && res.status < 400;
    } catch (err) {
      if (
        err instanceof Error &&
        err.message.includes('exceeded max size limit')
      ) {
        return true;
      }
      return false;
    }
  }

  async discoverFollowUpEvidence(query: string): Promise<EvidenceDto[]> {
    return this.fetchAndRecordSearchEvidence({
      query,
      limit: 4,
      ingestRetailers: false,
    });
  }

  async discoverAndCatalogProduct(input: {
    readonly query: string;
    readonly country: string;
    readonly currency: string;
  }): Promise<string[]> {
    const discoveredProductIds: string[] = [];
    const searchQuery = /\b(price|buy)\b/i.test(input.query)
      ? input.query
      : `${input.query} price`;

    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    const timeoutPromise = new Promise<void>((resolve) => {
      timeoutId = setTimeout(resolve, 10_000);
    });

    try {
      await Promise.race([
        this.fetchAndRecordSearchEvidence({
          query: searchQuery,
          limit: 4,
          searchDepth: 'fast',
          ingestRetailers: true,
          country: input.country,
          currency: input.currency,
          onProductIngested: async (productId) => {
            if (!discoveredProductIds.includes(productId)) {
              discoveredProductIds.push(productId);
            }
          },
        }),
        timeoutPromise,
      ]);
    } finally {
      if (timeoutId) {
        clearTimeout(timeoutId);
      }
    }
    return discoveredProductIds;
  }

  private async collectLiveWebEvidence(
    ctx: ResearchPipelineContext,
    options?: {
      readonly query?: string;
      readonly limit?: number;
      readonly forcedClaimKind?: ClaimKind;
      readonly includeDomains?: string[];
      readonly excludeDomains?: string[];
      readonly searchDepth?: 'ultra-fast' | 'fast' | 'basic' | 'advanced';
    },
  ): Promise<void> {
    const recorded = await this.fetchAndRecordSearchEvidence({
      query: options?.query ?? ctx.session.rawInput,
      limit: options?.limit ?? 6,
      forcedClaimKind: options?.forcedClaimKind,
      includeDomains: options?.includeDomains,
      excludeDomains: options?.excludeDomains,
      searchDepth: options?.searchDepth,
      ingestRetailers: !options?.forcedClaimKind,
      country: ctx.session.intent.country,
      currency: ctx.currency,
      onProductIngested: async (productId) => {
        if (ctx.products.some((p) => p.id === productId)) return;
        const product = await this.catalog.findProductById(productId);
        if (product && product.status === 'ACTIVE') {
          ctx.products.push(product);
          if (product.defaultVariantId) {
            ctx.targetVariantIds.add(product.defaultVariantId);
          }
        }
      },
    });
    for (const ev of recorded) {
      ctx.evidenceById.set(ev.id, ev);
    }
  }

  private markStageFromResult(
    ctx: ResearchPipelineContext,
    key: ResearchStage,
    result: StageExecutionResult,
  ): void {
    const stage = ctx.stages.find((s) => s.key === key);
    if (!stage) return;
    stage.status = result.skipped ? 'SKIPPED' : 'DONE';
    stage.finishedAt = new Date().toISOString();
    if (result.counts) {
      stage.counts = result.counts;
    }
  }

  private async fetchAndRecordSearchEvidence(options: {
    readonly query: string;
    readonly limit: number;
    readonly forcedClaimKind?: ClaimKind;
    readonly includeDomains?: string[];
    readonly excludeDomains?: string[];
    readonly searchDepth?: 'ultra-fast' | 'fast' | 'basic' | 'advanced';
    readonly ingestRetailers: boolean;
    readonly country?: string;
    readonly currency?: string;
    readonly onProductIngested?: (productId: string) => Promise<void>;
  }): Promise<EvidenceDto[]> {
    if (!this.searchPort?.isConfigured() || !this.sourcesService) {
      return [];
    }
    const recordedList: EvidenceDto[] = [];
    try {
      const results = await this.searchPort.search(options.query, {
        limit: options.limit,
        includeDomains: options.includeDomains,
        excludeDomains: options.excludeDomains,
        searchDepth: options.searchDepth ?? 'advanced',
        chunksPerSource: 3,
        country: options.country,
        timeoutMs: 15_000,
      });
      const nowIso = new Date().toISOString();
      const preferredCurrency = options.currency ?? 'BDT';

      const prepared = (
        await Promise.all(
          results.map(async (item) => {
            if (!item.snippet.trim()) return null;
            let parsedUrl: URL;
            try {
              parsedUrl = new URL(item.url);
            } catch {
              return null;
            }

            const source = this.sourcesService?.ensureDiscoveredSource
              ? await this.sourcesService.ensureDiscoveredSource({
                  hostname: parsedUrl.hostname,
                  baseUrl: parsedUrl.origin,
                })
              : ((await this.sourcesService?.findActiveByHostname(
                  parsedUrl.hostname,
                )) ?? (await this.sourcesService?.ensureWebDiscoverySource()));
            if (!source) return null;

            const isRetailer =
              source.type === 'RETAILER' ||
              source.type === 'OFFICIAL_RETAILER' ||
              source.type === 'PRICE_AGGREGATOR';

            if (
              options.ingestRetailers &&
              this.ingestUrlUseCase &&
              options.country &&
              options.currency &&
              (source.type === 'RETAILER' ||
                source.type === 'OFFICIAL_RETAILER')
            ) {
              const reachable = await this.isUrlReachable(
                item.url,
                parsedUrl.hostname,
              );
              if (reachable) {
                try {
                  const ingested = await this.ingestUrlUseCase.ingestUrl({
                    url: item.url,
                    country: options.country,
                    currency: options.currency,
                  });
                  if (
                    ingested.decision?.productId &&
                    options.onProductIngested
                  ) {
                    await options.onProductIngested(
                      ingested.decision.productId,
                    );
                  }
                } catch {
                  // Non-fatal: web pages without structured pricing fall back to snippet evidence below
                }
              }
            }

            const extractedPrice = isRetailer
              ? (this.sourcesService?.extractPriceFromSnippet?.(
                  item.snippet,
                  preferredCurrency,
                ) ?? null)
              : null;

            return { item, source, isRetailer, extractedPrice };
          }),
        )
      ).filter((entry): entry is NonNullable<typeof entry> => entry !== null);

      const urlsNeedingExtract = prepared
        .filter(
          (e) =>
            e.isRetailer && !e.extractedPrice && (e.item.score ?? 0.5) > 0.4,
        )
        .map((e) => e.item.url);

      const extractedByUrl = new Map<string, string>();
      if (urlsNeedingExtract.length > 0 && this.searchPort.extract) {
        const extractedPages = await this.searchPort.extract(
          urlsNeedingExtract,
          {
            query: `${options.query} price ${preferredCurrency}`,
            chunksPerSource: 3,
          },
        );
        for (const page of extractedPages) {
          extractedByUrl.set(page.url, page.rawContent);
        }
      }

      const recordedItems = await Promise.all(
        prepared.map(async ({ item, source, isRetailer, extractedPrice }) => {
          const rawPage = extractedByUrl.get(item.url);
          const resolvedPrice =
            extractedPrice ??
            (isRetailer && rawPage
              ? (this.sourcesService?.extractPriceFromSnippet?.(
                  rawPage,
                  preferredCurrency,
                ) ?? null)
              : null);

          const claimKind: ClaimKind =
            options.forcedClaimKind ??
            (source.type === 'COMMUNITY'
              ? 'COMMUNITY_OPINION'
              : source.type === 'RETAILER' ||
                  source.type === 'OFFICIAL_RETAILER' ||
                  source.type === 'MARKETPLACE'
                ? 'SOURCE_CLAIM'
                : 'INDEPENDENT_MEASUREMENT');

          const contentHash = createHash('sha256')
            .update(`${item.url}\n${item.snippet}`)
            .digest('hex');

          const claimText = resolvedPrice
            ? `${item.title} (${resolvedPrice.currency} ${Math.round(resolvedPrice.amountMinor / 100)}): ${item.snippet}`.slice(
                0,
                500,
              )
            : `${item.title}: ${item.snippet}`.slice(0, 500);

          return this.evidence.recordEvidence({
            subject: resolvedPrice ? 'PRICE' : 'FEATURE',
            subjectKey: source.domain.slice(0, 60) || 'web-search',
            sourceId: source.id,
            sourceType: source.type,
            url: item.url,
            title: item.title.slice(0, 200),
            claimKind,
            claim: claimText,
            value: resolvedPrice
              ? {
                  type: 'NUMBER',
                  number: resolvedPrice.amountMinor,
                  unit: resolvedPrice.currency,
                  normalizedNumber: resolvedPrice.amountMinor,
                  normalizedUnit: resolvedPrice.currency,
                  rawText: `${resolvedPrice.currency} ${Math.round(resolvedPrice.amountMinor / 100)}`,
                }
              : {
                  type: 'TEXT',
                  text: item.snippet.slice(0, 500),
                  rawText: item.snippet.slice(0, 500),
                },
            confidence: Math.min(0.9, Math.max(0.5, item.score ?? 0.7)),
            observedAt: item.publishedAt ?? nowIso,
            snapshot: {
              contentHash,
              fetchedAt: nowIso,
            },
            extractedBy: 'PARSER',
          });
        }),
      );
      recordedList.push(...recordedItems);
    } catch (err) {
      this.logger.warn(
        {
          event: 'live_web_discovery_failed',
          errorName: err instanceof Error ? err.name : 'UnknownError',
        },
        'Live web discovery failed; continuing with available evidence',
      );
    }
    return recordedList;
  }

  private buildReviewExcerpts(
    evidenceById: ReadonlyMap<string, EvidenceDto>,
  ): ReviewExcerptInputDto[] {
    return [...evidenceById.values()]
      .filter(
        (ev) =>
          ev.claimKind === 'USER_OPINION' ||
          ev.claimKind === 'INDEPENDENT_MEASUREMENT',
      )
      .slice(0, 30)
      .map((ev) => ({
        id: ev.id,
        evidenceId: ev.id,
        rating: null,
        verifiedPurchase: false,
        excerpt: ev.claim.slice(0, 500),
      }));
  }

  private async analyzeAlternatives(
    ctx: ResearchPipelineContext,
    validEvidenceIds: ReadonlySet<string>,
  ): Promise<StageExecutionResult> {
    if (ctx.products.length < 2 || validEvidenceIds.size === 0) {
      return { skipped: true, counts: { candidates: ctx.products.length } };
    }

    const primaryProduct = ctx.products[0];
    const baseSummary = ctx.priceSummaries[0]?.currentLowest?.priceMinor ?? 0;
    const allEvidence = [...ctx.evidenceById.values()];

    const altCandidates: AlternativeCandidateInputDto[] = ctx.products
      .slice(1, 6)
      .filter((candidate) => candidate.id !== primaryProduct?.id)
      .map((candidate) => {
        const evIds = allEvidence
          .filter((ev) => ev.productId === candidate.id)
          .map((ev) => ev.id)
          .slice(0, 20);
        const keySpecs: Record<string, string> = {};
        for (const spec of (ctx.specsByProductId.get(candidate.id) ?? []).slice(
          0,
          10,
        )) {
          if (spec.valueText) {
            keySpecs[spec.key] = spec.valueText;
          } else if (spec.valueNumber !== undefined) {
            keySpecs[spec.key] = `${spec.valueNumber}${spec.unit ?? ''}`;
          }
        }
        const candidateListingPrice = ctx.listings.find(
          (l) =>
            l.productId === candidate.id && l.current.priceMinor !== undefined,
        )?.current.priceMinor;
        const delta =
          candidateListingPrice !== undefined
            ? candidateListingPrice - baseSummary
            : 0;
        const relationship: ProductRelationshipType = 'ALTERNATIVE';
        const pricePosition: PricePosition =
          delta < -100 ? 'CHEAPER' : delta > 100 ? 'PREMIUM' : 'SIMILAR';

        return {
          productId: candidate.id,
          name: candidate.name,
          relationship,
          pricePosition,
          priceDeltaMinor: delta,
          currency: ctx.currency,
          keySpecs,
          evidenceIds:
            evIds.length > 0 ? evIds : [...validEvidenceIds].slice(0, 1),
        };
      });

    if (altCandidates.length === 0) {
      return { skipped: true, counts: { alternatives: 0 } };
    }

    ctx.alternativeAnalysis = await this.ai.compareAlternatives(
      altCandidates,
      validEvidenceIds,
    );
    return {
      counts: {
        alternatives: ctx.alternativeAnalysis.data.alternatives.length,
      },
    };
  }

  private async analyzeReviews(
    ctx: ResearchPipelineContext,
    reviewExcerpts: ReviewExcerptInputDto[],
    validEvidenceIds: ReadonlySet<string>,
  ): Promise<StageExecutionResult> {
    if (reviewExcerpts.length === 0) {
      return { skipped: true, counts: { themes: 0 } };
    }
    ctx.reviewAnalysis = await this.ai.analyzeReviews(
      reviewExcerpts,
      validEvidenceIds,
    );
    return {
      counts: { themes: ctx.reviewAnalysis.data.themes.length },
    };
  }

  private async buildAndPersistReport(
    ctx: ResearchPipelineContext,
    validEvidenceIds: ReadonlySet<string>,
  ): Promise<StageExecutionResult> {
    if (await this.isCancelled(ctx.sessionId)) {
      return { skipped: true };
    }

    const allEvidence = [...ctx.evidenceById.values()];
    const verifiedNumbers = buildVerifiedNumbersMap({
      listings: ctx.listings,
      priceSummaries: ctx.priceSummaries,
      evidence: allEvidence,
      currency: ctx.currency,
    });

    const prioritizedEvidence = [...allEvidence]
      .sort((a, b) => {
        const score = (ev: EvidenceDto) =>
          (ev.subject === 'PRICE' || ev.subject === 'SPECIFICATION' ? 1 : 0) +
          ev.confidence;
        return score(b) - score(a);
      })
      .slice(0, 24);

    const verifiedContext: ResearchSynthesizerInputDto = {
      mode: ctx.session.mode,
      rawInput: ctx.session.rawInput,
      country: ctx.session.intent.country,
      currency: ctx.currency,
      products: ctx.products.slice(0, 8).map((p) => ({
        id: p.id,
        name: p.name,
        slug: p.slug,
        defaultVariantId: p.defaultVariantId,
        specs: ctx.specsByProductId.get(p.id) ?? [],
      })),
      priceSummaries: ctx.priceSummaries.slice(0, 12),
      listings: ctx.listings.slice(0, 12),
      evidence: prioritizedEvidence.map((ev) => ({
        id: ev.id,
        productId: ev.productId,
        subject: ev.subject,
        subjectKey: ev.subjectKey,
        claimKind: ev.claimKind,
        claim: ev.claim,
        confidence: ev.confidence,
      })),
      ...(ctx.reviewAnalysis
        ? { reviewAnalysis: ctx.reviewAnalysis.data }
        : {}),
      ...(ctx.alternativeAnalysis
        ? { alternatives: ctx.alternativeAnalysis.data.alternatives }
        : {}),
    };

    const synthesized = await this.ai.synthesizeReport(
      verifiedContext,
      validEvidenceIds,
      verifiedNumbers,
    );

    if (await this.isCancelled(ctx.sessionId)) {
      return { skipped: true };
    }

    const effectiveVerdict =
      ctx.products.length === 0 &&
      ctx.listings.length === 0 &&
      synthesized.data.verdict === 'BUY_NOW'
        ? 'CONSIDER_ALTERNATIVES'
        : synthesized.data.verdict;

    const productNameById = new Map(ctx.products.map((p) => [p.id, p.name]));
    const enrichedFit = synthesized.data.fit.map((item) => {
      const name = productNameById.get(item.productId);
      return name ? { ...item, productName: name } : item;
    });

    const now = new Date();
    const staleAfter = new Date(now.getTime() + REPORT_STALE_WINDOW_MS);
    const notices = computeReportNotices({
      rawInput: ctx.session.rawInput,
      listings: ctx.listings,
      priceSummaries: ctx.priceSummaries,
      evidence: allEvidence,
      requirements: ctx.session.intent.requirements,
      fit: enrichedFit,
    });
    const blocks = buildReportBlocks({
      verdict: effectiveVerdict,
      condition: synthesized.data.condition,
      sections: synthesized.data.sections,
      fit: enrichedFit,
      notices,
      needsCheck: synthesized.data.needsCheck,
      followups: synthesized.data.followups,
    });
    const savedReport = await this.reports.upsertBySessionId({
      sessionId: ctx.sessionId,
      userId: ctx.session.userId,
      schemaVersion: REPORT_SCHEMA_VERSION,
      verdict: effectiveVerdict,
      blocks,
      notices,
      fit: enrichedFit,
      priceSnapshot: toPriceSnapshotItems(ctx.listings),
      dataSnapshotAt: now,
      staleAfter,
      modelInfo: synthesized.modelInfo,
    });

    const buildStage = ctx.stages.find((s) => s.key === 'BUILD_REPORT');
    const blockCount = savedReport.blocks?.length ?? 0;
    if (buildStage) {
      buildStage.status = 'DONE';
      buildStage.finishedAt = now.toISOString();
      buildStage.counts = { blocks: blockCount };
    }

    await this.sessions.finalizeSuccess({
      sessionId: ctx.sessionId,
      status: ctx.partialFailure ? 'PARTIAL' : 'COMPLETED',
      stages: ctx.stages,
      productIds: ctx.products.map((p) => p.id).slice(0, 20),
      reportId: savedReport.id,
      completedAt: now,
    });

    return { counts: { blocks: blockCount } };
  }
}
