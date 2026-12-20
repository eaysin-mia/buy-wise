import { randomBytes } from 'node:crypto';
import { Injectable, Optional } from '@nestjs/common';
import type { CursorPaginationQueryDto } from '@buywise/dtos';
import type { ModelInfoDto } from '@buywise/dtos/ai';
import type { AuthSessionDto } from '@buywise/dtos/auth';
import type { EvidenceDto, EvidenceRecordDto } from '@buywise/dtos/evidence';
import type { PublicListingItemDto } from '@buywise/dtos/listings';
import type { VariantPriceSummaryDto } from '@buywise/dtos/prices';
import type {
  ActionProposalDto,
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
  UpdateResearchDto,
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
  buildFollowUpSearchQuery,
  buildReportSourceCitations,
  buildVerifiedNumbersMap,
  collectReportEvidenceIds,
  createInitialStages,
  extractUrlHostname,
  GUEST_QUOTA_WINDOW_MS,
  normalizeLeadingSlashCommand,
  REGISTERED_QUOTA_WINDOW_MS,
  RESEARCH_STALE_TIMEOUT_MS,
} from '../domain/research.rules.js';
import { ResearchMessageRepository } from '../repositories/research-message/research-message.repository.js';
import { ResearchReportRepository } from '../repositories/research-report/research-report.repository.js';
import { ResearchSessionRepository } from '../repositories/research-session/research-session.repository.js';
import { ResearchActionService } from './research-action.service.js';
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
    @Optional() private readonly actionService?: ResearchActionService,
  ) {}

  async createResearch(
    authSession: AuthSessionDto | null,
    idempotencyKey: string,
    dto: CreateResearchDto,
    nowMs = Date.now(),
    requestId?: string,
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

    await this.assertWithinQuota(actor, nowMs);

    const explicitRequirements = dto.requirements ?? [];
    const attachedProductIds = dto.productIds ?? [];
    const intent: ResearchSessionIntentDto = {
      brandIds: [],
      brandNames: [],
      productIds: attachedProductIds,
      productNames: [],
      variantIds: dto.variantIds ?? [],
      country: dto.country,
      usage: [],
      requirements: explicitRequirements.slice(0, 20),
      priorities: [],
      parsedBy: {
        provider: 'system',
        model: 'pending-parse',
        promptVersion: 'pending',
      },
      parseConfidence: 0,
    };

    const { session, replayed } = await this.sessions.createWithIdempotency(
      {
        userId: actor.userId,
        idempotencyKey,
        mode: effectiveMode,
        inputType: dto.inputType,
        rawInput: cleanRawInput,
        intent,
        status: 'QUEUED',
        stages: createInitialStages(),
        productIds: attachedProductIds,
        quotaChargedAt: new Date(nowMs),
      },
      nowMs,
    );

    if (!replayed && session.status === 'QUEUED') {
      await this.triggerResearch(session.id, requestId);
    }

    return this.toCreateResponse(session);
  }

  async clarifyResearch(
    authSession: AuthSessionDto | null,
    sessionId: string,
    dto: SubmitClarificationDto,
    nowMs = Date.now(),
    requestId?: string,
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

    await this.triggerResearch(updated.id, requestId);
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
    if (actor.isAnonymous) {
      this.ai.assertWithinQuota({ isAnonymous: true, recentResearchCount: 1 });
    }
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
    requestId?: string,
  ): Promise<CreateResearchResponseDto> {
    const actor = this.requireActor(authSession);
    if (actor.isAnonymous) {
      this.ai.assertWithinQuota({ isAnonymous: true, recentResearchCount: 1 });
    }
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

    await this.triggerResearch(updated.id, requestId);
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
    if (actor.isAnonymous) {
      this.ai.assertWithinQuota({ isAnonymous: true, recentResearchCount: 1 });
    }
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
    if (actor.isAnonymous) {
      this.ai.assertWithinQuota({ isAnonymous: true, recentResearchCount: 1 });
    }
    const owned = await this.getOwnedSession(actor.userId, sessionId);

    if (this.actionService) {
      const actionProposal = await this.actionService.planFollowUpAction({
        authSession,
        session: owned,
        userMessage: dto.content,
      });
      if (actionProposal) {
        const answer =
          actionProposal.status === 'NEEDS_INPUT'
            ? 'Please provide the missing details below so I can prepare this action:'
            : `${actionProposal.summary}. Review and confirm below to proceed.`;
        const modelInfo: ModelInfoDto = {
          provider: 'deterministic',
          model: 'research-action-planner',
          promptVersion: 'follow-up-action.v1',
        };
        const { userMessage, assistantMessage } =
          await this.persistConversationTurn(
            sessionId,
            actor.userId,
            dto.content,
            answer,
            [],
            modelInfo,
            actionProposal,
          );
        return {
          userMessage,
          assistantMessage,
          answer,
          evidenceIds: [],
          claims: [
            {
              text: answer,
              support: 'SUPPORTED',
              claimKind: 'SYSTEM_OBSERVATION',
              evidenceIds: [],
            },
          ],
          actionProposal,
        };
      }
    }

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
    onStatus?: (stage: string) => void;
  }): Promise<PostResearchMessageResponseDto | null> {
    const actor = this.requireActor(params.authSession);
    if (actor.isAnonymous) {
      this.ai.assertWithinQuota({ isAnonymous: true, recentResearchCount: 1 });
    }
    const owned = await this.getOwnedSession(actor.userId, params.sessionId);

    if (this.actionService) {
      params.onStatus?.('Understanding your request...');
      const actionProposal = await this.actionService.planFollowUpAction({
        authSession: params.authSession,
        session: owned,
        userMessage: params.dto.content,
      });
      if (params.signal.aborted) {
        return null;
      }
      if (actionProposal) {
        const answer =
          actionProposal.status === 'NEEDS_INPUT'
            ? 'Please provide the missing details below so I can prepare this action:'
            : `${actionProposal.summary}. Review and confirm below to proceed.`;
        params.onDelta(answer);
        const modelInfo: ModelInfoDto = {
          provider: 'deterministic',
          model: 'research-action-planner',
          promptVersion: 'follow-up-action.v1',
        };
        const { userMessage, assistantMessage } =
          await this.persistConversationTurn(
            params.sessionId,
            actor.userId,
            params.dto.content,
            answer,
            [],
            modelInfo,
            actionProposal,
          );
        return {
          userMessage,
          assistantMessage,
          answer,
          evidenceIds: [],
          claims: [
            {
              text: answer,
              support: 'SUPPORTED',
              claimKind: 'SYSTEM_OBSERVATION',
              evidenceIds: [],
            },
          ],
          actionProposal,
        };
      }
    }

    params.onStatus?.('Searching verified session evidence...');
    const context = await this.collectFollowUpContext(owned, params.dto);

    params.onStatus?.('Writing grounded response...');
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

  async renameSession(
    authSession: AuthSessionDto | null,
    sessionId: string,
    dto: UpdateResearchDto,
  ): Promise<ResearchSessionDto> {
    const actor = this.requireActor(authSession);
    const updated = await this.sessions.updateOwnedTitle(
      sessionId,
      actor.userId,
      dto.title,
    );
    if (!updated) {
      throw new ResearchSessionNotFoundError(sessionId);
    }
    return updated;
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

  private async triggerResearch(
    sessionId: string,
    requestId?: string,
  ): Promise<void> {
    if (requestId) {
      await this.orchestrator.enqueueAndTrigger(sessionId, requestId);
      return;
    }
    await this.orchestrator.enqueueAndTrigger(sessionId);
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
    actionProposal?: ActionProposalDto,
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
          ...(actionProposal ? { actionProposal } : {}),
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

  async transferAnonymousUserData(
    anonymousUserId: string,
    newUserId: string,
  ): Promise<void> {
    if (!anonymousUserId || !newUserId || anonymousUserId === newUserId) {
      return;
    }
    await this.tx.withTransaction(async (tx) => {
      await Promise.all([
        this.sessions.reassignUser(anonymousUserId, newUserId, tx),
        this.reports.reassignUser(anonymousUserId, newUserId, tx),
        this.messages.reassignUser(anonymousUserId, newUserId, tx),
      ]);
    });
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
