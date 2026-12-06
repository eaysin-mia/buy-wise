import { randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { CursorPaginationQueryDto } from '@buywise/dtos';
import type { ModelInfoDto } from '@buywise/dtos/ai';
import type { AuthSessionDto } from '@buywise/dtos/auth';
import type { EvidenceDto, EvidenceRecordDto } from '@buywise/dtos/evidence';
import type { PublicListingItemDto } from '@buywise/dtos/listings';
import type { VariantPriceSummaryDto } from '@buywise/dtos/prices';
import type {
  CreateResearchDto,
  CreateResearchMessageDto,
  CreateResearchResponseDto,
  PaginatedResearchMessagesDto,
  PaginatedResearchSessionsDto,
  PostResearchMessageResponseDto,
  ResearchMessageDto,
  ResearchReportDto,
  ResearchSessionDto,
  ResearchSessionIntentDto,
  ShareResearchResponseDto,
  SubmitClarificationDto,
} from '@buywise/dtos/research';
import { TransactionService } from '#infra/database/transaction.service.js';
import { AiService } from '#modules/ai/application/ai.service.js';
import { EvidenceService } from '#modules/evidence/application/evidence.service.js';
import { JobQueueService } from '#modules/ingestion/application/job-queue.service.js';
import { SourcesService } from '#modules/ingestion/application/sources.service.js';
import { ListingsService } from '#modules/listings/application/listings.service.js';
import { PricesService } from '#modules/prices/application/prices.service.js';
import {
  ResearchOwnershipError,
  ResearchReportNotFoundError,
  ResearchSessionNotFoundError,
  ResearchStateConflictError,
  ResearchUnauthorizedError,
  ResearchValidationError,
} from '../domain/research.errors.js';
import {
  applyClarificationAnswers,
  buildClarificationsForQuery,
  buildFollowUpSearchQuery,
  buildReportSourceCitations,
  buildVerifiedNumbersMap,
  collectReportEvidenceIds,
  createInitialStages,
  extractUrlHostname,
  GUEST_QUOTA_WINDOW_MS,
  normalizeLeadingSlashCommand,
  REGISTERED_QUOTA_WINDOW_MS,
  REPORT_STALE_WINDOW_MS,
  RESEARCH_STALE_TIMEOUT_MS,
} from '../domain/research.rules.js';
import { ResearchMessageRepository } from '../repositories/research-message/research-message.repository.js';
import { ResearchReportRepository } from '../repositories/research-report/research-report.repository.js';
import { ResearchSessionRepository } from '../repositories/research-session/research-session.repository.js';
import { ResearchOrchestratorService } from './research-orchestrator.service.js';

interface ResearchActor {
  readonly userId: string;
  readonly isAnonymous: boolean;
}

interface FollowUpContextBundle {
  readonly evidenceRecords: EvidenceRecordDto[];
  readonly verifiedNumbers: Record<string, string | number>;
}

interface PersistedConversationTurn {
  readonly userMessage: ResearchMessageDto;
  readonly assistantMessage: ResearchMessageDto;
}

@Injectable()
export class ResearchService {
  constructor(
    private readonly sessions: ResearchSessionRepository,
    private readonly reports: ResearchReportRepository,
    private readonly messages: ResearchMessageRepository,
    private readonly orchestrator: ResearchOrchestratorService,
    private readonly ai: AiService,
    private readonly evidence: EvidenceService,
    private readonly sources: SourcesService,
    private readonly listings: ListingsService,
    private readonly prices: PricesService,
    private readonly jobs: JobQueueService,
    private readonly tx: TransactionService,
  ) {}

  async createResearch(
    authSession: AuthSessionDto | null,
    idempotencyKey: string,
    dto: CreateResearchDto,
    nowMs = Date.now(),
  ): Promise<CreateResearchResponseDto> {
    const actor = this.requireActor(authSession);
    const existing = await this.sessions.findActiveIdempotencyMatch(
      actor.userId,
      idempotencyKey,
      nowMs,
    );
    if (existing) {
      return this.toCreateResponse(existing);
    }

    const normalizedInput = normalizeLeadingSlashCommand(
      dto.rawInput,
      dto.mode,
    );
    const cleanRawInput = normalizedInput.rawInput;
    const effectiveMode = normalizedInput.mode;

    if (dto.inputType === 'URL') {
      const host = extractUrlHostname(cleanRawInput);
      if (!host) {
        throw new ResearchValidationError('URL input must use http or https');
      }
    }

    const parsed = await this.ai.parseQuery({
      rawInput: cleanRawInput,
      country: dto.country,
      currency: dto.currency,
    });

    const explicitRequirements = dto.requirements ?? [];
    const attachedProductIds = dto.productIds ?? [];
    const isMetaHelp =
      Boolean(parsed.data.isMetaHelp) && attachedProductIds.length === 0;
    const isOutOfScope =
      !isMetaHelp &&
      Boolean(parsed.data.isOutOfScope) &&
      attachedProductIds.length === 0;
    const skipPipeline = isMetaHelp || isOutOfScope;
    const clarifications = skipPipeline
      ? []
      : buildClarificationsForQuery({
          inputType: dto.inputType,
          rawInput: cleanRawInput,
          parsedIntent: parsed.data,
          attachedProductIds,
          explicitRequirements,
        });

    const needsClarification = clarifications.length > 0;
    if (!needsClarification && !skipPipeline) {
      await this.assertWithinQuota(actor, nowMs);
    }

    const mergedRequirements = [
      ...parsed.data.requirements,
      ...explicitRequirements,
    ].slice(0, 20);

    const intent: ResearchSessionIntentDto = {
      categoryText: parsed.data.categoryText,
      brandIds: [],
      brandNames: parsed.data.brandNames,
      productIds: attachedProductIds,
      productNames: parsed.data.productNames,
      variantIds: dto.variantIds ?? [],
      ...(parsed.data.budget ? { budget: parsed.data.budget } : {}),
      country: dto.country,
      usage: parsed.data.usage,
      requirements: mergedRequirements,
      priorities: parsed.data.priorities,
      parsedBy: parsed.modelInfo,
      parseConfidence: parsed.data.parseConfidence,
      ...(isOutOfScope ? { isOutOfScope: true } : {}),
    };

    const { session, replayed } = await this.sessions.createWithIdempotency(
      {
        userId: actor.userId,
        idempotencyKey,
        mode: effectiveMode,
        inputType: dto.inputType,
        rawInput: cleanRawInput,
        intent,
        status: skipPipeline
          ? 'COMPLETED'
          : needsClarification
            ? 'NEEDS_CLARIFICATION'
            : 'QUEUED',
        ...(needsClarification ? { clarifications } : {}),
        stages: createInitialStages(),
        productIds: attachedProductIds,
        ...(needsClarification || skipPipeline
          ? {}
          : { quotaChargedAt: new Date(nowMs) }),
      },
      nowMs,
    );

    if (isMetaHelp) {
      const now = new Date(nowMs);
      const metaHelpNotice = {
        code: 'META_HELP' as const,
        message:
          'BuyWise is an evidence-grounded shopping research assistant. Ask about any product, price in Bangladesh, side-by-side comparison, or budget recommendation.',
      };
      const report = await this.reports.upsertBySessionId({
        sessionId: session.id,
        userId: actor.userId,
        schemaVersion: 2,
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
      return {
        id: session.id,
        status: 'COMPLETED',
        report,
      };
    }

    if (isOutOfScope) {
      const now = new Date(nowMs);
      const outOfScopeNotice = {
        code: 'OUT_OF_SCOPE' as const,
        message:
          'This request is outside BuyWise’s shopping research scope. Try asking about products, prices, specs, or alternatives.',
      };
      const report = await this.reports.upsertBySessionId({
        sessionId: session.id,
        userId: actor.userId,
        schemaVersion: 2,
        verdict: 'INSUFFICIENT_DATA',
        notices: [outOfScopeNotice],
        blocks: [{ type: 'notice', ...outOfScopeNotice }],
        fit: [],
        priceSnapshot: [],
        dataSnapshotAt: now,
        staleAfter: new Date(nowMs + REPORT_STALE_WINDOW_MS),
        modelInfo: parsed.modelInfo,
      });
      return {
        id: session.id,
        status: 'COMPLETED',
        report,
      };
    }

    if (!replayed && session.status === 'QUEUED') {
      if (effectiveMode === 'QUICK' && attachedProductIds.length > 0) {
        await this.orchestrator.runPipeline(session.id);
        const quickReport = await this.reports.findBySessionId(session.id);
        if (quickReport) {
          const hydrated = await this.hydrateReportSources(quickReport);
          return {
            id: session.id,
            status: 'COMPLETED',
            report: hydrated,
          };
        }
      }
      await this.orchestrator.enqueueAndTrigger(session.id);
    }

    return this.toCreateResponse(session);
  }

  async clarifyResearch(
    authSession: AuthSessionDto | null,
    sessionId: string,
    dto: SubmitClarificationDto,
    nowMs = Date.now(),
  ): Promise<CreateResearchResponseDto> {
    const actor = this.requireActor(authSession);
    const owned = await this.getOwnedSession(actor.userId, sessionId);
    if (owned.status !== 'NEEDS_CLARIFICATION') {
      throw new ResearchStateConflictError(
        `Session "${sessionId}" is not awaiting clarification`,
      );
    }

    await this.assertWithinQuota(actor, nowMs);

    const applied = applyClarificationAnswers({
      intent: owned.intent,
      clarifications: owned.clarifications ?? [],
      answers: dto.answers,
      skip: dto.skip,
    });

    const updated = await this.sessions.transitionClarifiedToQueued({
      sessionId,
      userId: actor.userId,
      intent: applied.intent,
      clarifications: applied.clarifications,
      chargedAt: new Date(nowMs),
    });
    if (!updated) {
      throw new ResearchStateConflictError(
        `Session "${sessionId}" could not be transitioned from NEEDS_CLARIFICATION`,
      );
    }

    await this.orchestrator.enqueueAndTrigger(updated.id);
    return { id: updated.id, status: updated.status };
  }

  listHistory(
    authSession: AuthSessionDto | null,
    query: CursorPaginationQueryDto,
  ): Promise<PaginatedResearchSessionsDto> {
    const actor = this.requireActor(authSession);
    return this.sessions.listByUser(actor.userId, query);
  }

  getSession(
    authSession: AuthSessionDto | null,
    sessionId: string,
  ): Promise<ResearchSessionDto> {
    const actor = this.requireActor(authSession);
    return this.getOwnedSession(actor.userId, sessionId);
  }

  async cancelSession(
    authSession: AuthSessionDto | null,
    sessionId: string,
  ): Promise<ResearchSessionDto> {
    const actor = this.requireActor(authSession);
    const owned = await this.getOwnedSession(actor.userId, sessionId);
    if (
      owned.status !== 'NEEDS_CLARIFICATION' &&
      owned.status !== 'QUEUED' &&
      owned.status !== 'RUNNING'
    ) {
      throw new ResearchStateConflictError(
        `Cannot cancel research session in "${owned.status}" state`,
      );
    }

    const cancelled = await this.sessions.cancelOwned(sessionId, actor.userId);
    if (!cancelled) {
      throw new ResearchStateConflictError(
        `Session "${sessionId}" changed state before cancellation`,
      );
    }

    await this.jobs.cancelQueuedByDedupeKey(
      `research:${sessionId}`,
      'Research session cancelled by owner',
    );
    return cancelled;
  }

  async regenerateReport(
    authSession: AuthSessionDto | null,
    sessionId: string,
    nowMs = Date.now(),
  ): Promise<CreateResearchResponseDto> {
    const actor = this.requireActor(authSession);
    const owned = await this.getOwnedSession(actor.userId, sessionId);
    if (
      owned.status === 'NEEDS_CLARIFICATION' ||
      owned.status === 'QUEUED' ||
      owned.status === 'RUNNING' ||
      owned.status === 'CANCELLED'
    ) {
      throw new ResearchStateConflictError(
        `Cannot regenerate report while session is "${owned.status}"`,
      );
    }

    await this.assertWithinQuota(actor, nowMs);

    const updated = await this.sessions.markRegenerating({
      sessionId,
      userId: actor.userId,
      stages: createInitialStages(),
      chargedAt: new Date(nowMs),
    });
    if (!updated) {
      throw new ResearchStateConflictError(
        `Session "${sessionId}" could not be queued for regeneration`,
      );
    }

    await this.orchestrator.enqueueAndTrigger(updated.id);
    return { id: updated.id, status: updated.status };
  }

  async getReport(
    authSession: AuthSessionDto | null,
    sessionId: string,
  ): Promise<ResearchReportDto> {
    const actor = this.requireActor(authSession);
    await this.getOwnedSession(actor.userId, sessionId);
    const report = await this.reports.findBySessionId(sessionId);
    if (!report) {
      throw new ResearchReportNotFoundError(sessionId);
    }
    return this.hydrateReportSources(report);
  }

  async getSharedReport(shareToken: string): Promise<ResearchReportDto> {
    const session = await this.sessions.findByShareToken(shareToken);
    if (!session) {
      throw new ResearchReportNotFoundError(shareToken);
    }
    const report = await this.reports.findBySessionId(session.id);
    if (!report) {
      throw new ResearchReportNotFoundError(session.id);
    }
    return this.hydrateReportSources(report);
  }

  async submitFeedback(
    authSession: AuthSessionDto | null,
    sessionId: string,
    dto: { productId: string; action: 'NOT_INTERESTED' | 'MORE_LIKE_THIS' },
  ): Promise<ResearchSessionDto> {
    const actor = this.requireActor(authSession);
    await this.getOwnedSession(actor.userId, sessionId);
    const updated = await this.sessions.upsertFeedback(
      sessionId,
      actor.userId,
      dto.productId,
      dto.action,
    );
    if (!updated) {
      throw new ResearchSessionNotFoundError(sessionId);
    }
    return updated;
  }

  async shareSession(
    authSession: AuthSessionDto | null,
    sessionId: string,
  ): Promise<ShareResearchResponseDto> {
    const actor = this.requireActor(authSession);
    const owned = await this.getOwnedSession(actor.userId, sessionId);
    if (owned.isShared && owned.shareToken) {
      return { shareToken: owned.shareToken };
    }
    const shareToken = randomBytes(24).toString('base64url');
    const updated = await this.sessions.setShareToken(
      sessionId,
      actor.userId,
      shareToken,
    );
    if (!updated?.shareToken) {
      throw new ResearchSessionNotFoundError(sessionId);
    }
    return { shareToken: updated.shareToken };
  }

  async unshareSession(
    authSession: AuthSessionDto | null,
    sessionId: string,
  ): Promise<void> {
    const actor = this.requireActor(authSession);
    await this.getOwnedSession(actor.userId, sessionId);
    await this.sessions.revokeShareToken(sessionId, actor.userId);
  }

  async listMessages(
    authSession: AuthSessionDto | null,
    sessionId: string,
    query: CursorPaginationQueryDto,
  ): Promise<PaginatedResearchMessagesDto> {
    const actor = this.requireActor(authSession);
    await this.getOwnedSession(actor.userId, sessionId);
    return this.messages.listBySession(sessionId, query);
  }

  async postFollowUpMessage(
    authSession: AuthSessionDto | null,
    sessionId: string,
    dto: CreateResearchMessageDto,
  ): Promise<PostResearchMessageResponseDto> {
    const actor = this.requireActor(authSession);
    const owned = await this.getOwnedSession(actor.userId, sessionId);
    const context = await this.collectFollowUpContext(owned, dto);

    let aiReply = await this.ai.answerFollowUp(
      dto.content,
      context.evidenceRecords,
      context.verifiedNumbers,
    );

    if (
      aiReply.data.evidenceIds.length === 0 &&
      dto.content.trim().length >= 3 &&
      typeof this.orchestrator.discoverFollowUpEvidence === 'function'
    ) {
      const searchQuery = buildFollowUpSearchQuery(owned.rawInput, dto.content);
      const extraEvidence =
        await this.orchestrator.discoverFollowUpEvidence(searchQuery);
      if (extraEvidence.length > 0) {
        const extraRecords: EvidenceRecordDto[] = extraEvidence.map((ev) => ({
          id: ev.id,
          source: ev.sourceType,
          url: ev.url,
          observedAt: ev.observedAt,
          claim: ev.claim,
          claimKind: ev.claimKind,
          confidence: ev.confidence,
        }));
        aiReply = await this.ai.answerFollowUp(
          dto.content,
          [...context.evidenceRecords, ...extraRecords],
          context.verifiedNumbers,
        );
      }
    }

    const { userMessage, assistantMessage } =
      await this.persistConversationTurn(
        sessionId,
        actor.userId,
        dto.content,
        aiReply.data.answer,
        aiReply.data.evidenceIds,
        aiReply.modelInfo,
      );

    return {
      userMessage,
      assistantMessage,
      answer: aiReply.data.answer,
      evidenceIds: aiReply.data.evidenceIds,
      claims: aiReply.data.claims,
    };
  }

  async streamFollowUpMessage(params: {
    authSession: AuthSessionDto | null;
    sessionId: string;
    dto: CreateResearchMessageDto;
    signal: AbortSignal;
    onDelta: (text: string) => void;
  }): Promise<PostResearchMessageResponseDto | null> {
    const actor = this.requireActor(params.authSession);
    const owned = await this.getOwnedSession(actor.userId, params.sessionId);
    const context = await this.collectFollowUpContext(owned, params.dto);

    let fullText = '';
    for await (const delta of this.ai.streamFollowUpAnswer(
      params.dto.content,
      context.evidenceRecords,
      context.verifiedNumbers,
      params.signal,
    )) {
      if (params.signal.aborted) {
        return null;
      }
      fullText += delta;
      params.onDelta(delta);
    }

    if (params.signal.aborted || !fullText.trim()) {
      return null;
    }

    const answer = fullText.trim().slice(0, 4000);
    const evidenceIds = context.evidenceRecords
      .filter((ev) => {
        if (answer.includes(ev.id)) return true;
        if (!ev.url) return false;
        try {
          const host = new URL(ev.url).hostname.replace(/^www\./, '');
          return answer.toLowerCase().includes(host.toLowerCase());
        } catch {
          return false;
        }
      })
      .map((ev) => ev.id)
      .slice(0, 20);

    const modelInfo: ModelInfoDto = {
      provider: 'streaming',
      model: owned.intent.parsedBy.model,
      promptVersion: 'follow-up-stream.v1',
    };

    const { userMessage, assistantMessage } =
      await this.persistConversationTurn(
        params.sessionId,
        actor.userId,
        params.dto.content,
        answer,
        evidenceIds,
        modelInfo,
      );

    return {
      userMessage,
      assistantMessage,
      answer,
      evidenceIds,
      claims: [
        {
          text: answer.slice(0, 500),
          support: evidenceIds.length > 0 ? 'SUPPORTED' : 'PARTIAL',
          claimKind: 'AI_DERIVED',
          evidenceIds,
        },
      ],
    };
  }

  async deleteSession(
    authSession: AuthSessionDto | null,
    sessionId: string,
  ): Promise<void> {
    const actor = this.requireActor(authSession);
    await this.getOwnedSession(actor.userId, sessionId);
    await this.tx.withTransaction(async (tx) => {
      await this.sessions.deleteOwnedById(sessionId, actor.userId, tx);
      await this.reports.deleteBySessionId(sessionId, tx);
      await this.messages.deleteBySessionId(sessionId, tx);
    });
    await this.jobs.cancelQueuedByDedupeKey(
      `research:${sessionId}`,
      'Research session deleted by owner',
    );
  }

  reapStaleSessions(nowMs = Date.now()): Promise<number> {
    const now = new Date(nowMs);
    const staleBefore = new Date(nowMs - RESEARCH_STALE_TIMEOUT_MS);
    return this.sessions.reapStaleRunning(staleBefore, now);
  }

  private requireActor(authSession: AuthSessionDto | null): ResearchActor {
    if (!authSession) {
      throw new ResearchUnauthorizedError();
    }
    return {
      userId: authSession.user.id,
      isAnonymous: Boolean(authSession.user.isAnonymous),
    };
  }

  private async collectFollowUpContext(
    owned: ResearchSessionDto,
    dto: CreateResearchMessageDto,
  ): Promise<FollowUpContextBundle> {
    const [report, priorMessages] = await Promise.all([
      this.reports.findBySessionId(owned.id),
      this.messages.listBySession(owned.id, { limit: 50 }),
    ]);
    const evidenceById = new Map<string, EvidenceDto>();
    const contextEvidenceIds = new Set<string>(
      report ? collectReportEvidenceIds(report) : [],
    );
    for (const msg of priorMessages.items) {
      for (const id of msg.evidenceIds) {
        contextEvidenceIds.add(id);
      }
    }

    if (contextEvidenceIds.size > 0) {
      const storedEvidence = await this.evidence.findEvidenceByIds([
        ...contextEvidenceIds,
      ]);
      for (const ev of storedEvidence) {
        if (ev.status !== 'RETRACTED') {
          evidenceById.set(ev.id, ev);
        }
      }
    }

    const productIds = (
      dto.productIds && dto.productIds.length > 0
        ? dto.productIds
        : owned.productIds
    ).slice(0, 5);
    const allListings: PublicListingItemDto[] = [];
    for (const productId of productIds) {
      const [evPage, listingRes] = await Promise.all([
        this.evidence.listProductEvidence(productId, { limit: 30 }),
        this.listings.getProductListings(productId, {
          country: owned.intent.country,
          sort: 'price',
        }),
      ]);
      for (const ev of evPage.items) {
        if (ev.status !== 'RETRACTED') {
          evidenceById.set(ev.id, ev);
        }
      }
      allListings.push(...listingRes.items);
    }

    const sessionEvidence = [...evidenceById.values()];
    const currency =
      owned.intent.budget?.currency ??
      (owned.intent.country === 'BD' ? 'BDT' : 'USD');

    const rawSummaries = await Promise.all(
      owned.intent.variantIds.slice(0, 5).map((variantId) =>
        this.prices.findVariantPriceSummary({
          variantId,
          country: owned.intent.country,
          currency,
          condition: 'NEW',
        }),
      ),
    );
    const priceSummaries: VariantPriceSummaryDto[] = [];
    for (const summary of rawSummaries) {
      if (summary) {
        priceSummaries.push(summary);
      }
    }

    const verifiedNumbers = buildVerifiedNumbersMap({
      listings: allListings,
      priceSummaries,
      evidence: sessionEvidence,
      currency,
    });

    const evidenceRecords: EvidenceRecordDto[] = sessionEvidence.map((ev) => ({
      id: ev.id,
      source: ev.sourceType,
      url: ev.url,
      observedAt: ev.observedAt,
      claim: ev.claim,
      claimKind: ev.claimKind,
      confidence: ev.confidence,
    }));

    return { evidenceRecords, verifiedNumbers };
  }

  private async persistConversationTurn(
    sessionId: string,
    userId: string,
    question: string,
    answer: string,
    evidenceIds: readonly string[],
    modelInfo: ResearchMessageDto['modelInfo'],
  ): Promise<PersistedConversationTurn> {
    return this.tx.withTransaction(async (tx) => {
      const userMessage = await this.messages.create(
        {
          sessionId,
          userId,
          role: 'USER',
          content: question,
          evidenceIds: [],
        },
        tx,
      );

      const assistantMessage = await this.messages.create(
        {
          sessionId,
          userId,
          role: 'ASSISTANT',
          content: answer,
          evidenceIds: [...evidenceIds],
          modelInfo,
        },
        tx,
      );

      return { userMessage, assistantMessage };
    });
  }

  private async assertWithinQuota(
    actor: ResearchActor,
    nowMs: number,
  ): Promise<void> {
    const windowMs = actor.isAnonymous
      ? GUEST_QUOTA_WINDOW_MS
      : REGISTERED_QUOTA_WINDOW_MS;
    const recentCount = await this.sessions.countQuotaChargesSince(
      actor.userId,
      new Date(nowMs - windowMs),
    );
    this.ai.assertWithinQuota({
      isAnonymous: actor.isAnonymous,
      recentResearchCount: recentCount,
    });
  }

  private async getOwnedSession(
    userId: string,
    sessionId: string,
  ): Promise<ResearchSessionDto> {
    const session = await this.sessions.findById(sessionId);
    if (!session) {
      throw new ResearchSessionNotFoundError(sessionId);
    }
    if (session.userId !== userId) {
      throw new ResearchOwnershipError();
    }
    return session;
  }

  private toCreateResponse(
    session: ResearchSessionDto,
  ): CreateResearchResponseDto {
    return {
      id: session.id,
      status: session.status,
      ...(session.status === 'NEEDS_CLARIFICATION' &&
      session.clarifications &&
      session.clarifications.length > 0
        ? { clarifications: session.clarifications }
        : {}),
    };
  }

  private async hydrateReportSources(
    report: ResearchReportDto,
    nowMs = Date.now(),
  ): Promise<ResearchReportDto> {
    const staleAtMs = Date.parse(report.staleAfter);
    const isStale = Number.isFinite(staleAtMs) && nowMs > staleAtMs;
    const existingNotices = report.notices ?? [];
    const hasStaleNotice = existingNotices.some((n) => n.code === 'STALE_DATA');
    const notices =
      isStale && !hasStaleNotice
        ? [
            ...existingNotices,
            {
              code: 'STALE_DATA' as const,
              message:
                'This report has passed its freshness window. Refresh to check latest prices and stock.',
            },
          ]
        : existingNotices;

    const evidenceIds = collectReportEvidenceIds(report);
    if (evidenceIds.length === 0) {
      return { ...report, notices };
    }
    const evidenceList = await this.evidence.findEvidenceByIds(evidenceIds);
    const sourceIds = evidenceList.map((ev) => ev.sourceId);
    const sourceList = await this.sources.findSourcesByIds(sourceIds);
    const sourcesById = new Map(sourceList.map((s) => [s.id, s]));

    return {
      ...report,
      notices,
      sources: buildReportSourceCitations(evidenceList, sourcesById),
    };
  }
}
