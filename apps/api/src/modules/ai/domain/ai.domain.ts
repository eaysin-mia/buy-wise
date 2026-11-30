import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import {
  type AlternativeCandidateInputDto,
  type AlternativeEngineOutputDto,
  AlternativeEngineOutputSchema,
  type EmbeddingDto,
  type FollowUpOutputDto,
  FollowUpOutputSchema,
  type ModelInfoDto,
  QueryIntentSchema,
  type QueryIntentDto,
  type QueryParserInputDto,
  type ResearchSynthesizerOutputDto,
  ResearchSynthesizerOutputSchema,
  type ReviewAnalysisDto,
  ReviewAnalysisSchema,
  type ReviewExcerptInputDto,
} from '@buywise/dtos/ai';
import type { EvidenceRecordDto } from '@buywise/dtos/evidence';
import { AiProviderError, AiQuotaExceededError } from '../ai.errors.js';
import { ALTERNATIVE_ENGINE_SYSTEM_PROMPT } from '../prompts/alternative-engine.prompt.js';
import { FOLLOW_UP_SYSTEM_PROMPT } from '../prompts/follow-up.prompt.js';
import { QUERY_PARSER_SYSTEM_PROMPT } from '../prompts/query-parser.prompt.js';
import { RESEARCH_SYNTHESIZER_SYSTEM_PROMPT } from '../prompts/research-synthesizer.prompt.js';
import { REVIEW_ANALYZER_SYSTEM_PROMPT } from '../prompts/review-analyzer.prompt.js';
import { LlmRouterService } from '../providers/llm-router.service.js';
import { EmbeddingRepository } from '../repositories/embedding.repository.js';
import { EvidenceGateService } from './evidence-gate.service.js';

export const REGISTERED_DAILY_RESEARCH_QUOTA = 20;
export const GUEST_HOURLY_RESEARCH_QUOTA = 5;
const PRODUCT_EMBEDDING_MODEL = 'text-embedding-004';

@Injectable()
export class AiDomain {
  constructor(
    private readonly llmRouter: LlmRouterService,
    private readonly evidenceGate: EvidenceGateService,
    private readonly embeddingRepository: EmbeddingRepository,
  ) {}

  assertWithinQuota(params: {
    isAnonymous: boolean;
    recentResearchCount: number;
  }): void {
    const limit = params.isAnonymous
      ? GUEST_HOURLY_RESEARCH_QUOTA
      : REGISTERED_DAILY_RESEARCH_QUOTA;
    if (params.recentResearchCount >= limit) {
      throw new AiQuotaExceededError(
        params.isAnonymous
          ? `Guest research limit reached (${limit}/hour)`
          : `Daily research limit reached (${limit}/day)`,
      );
    }
  }

  async parseQuery(
    input: QueryParserInputDto,
  ): Promise<{ data: QueryIntentDto; modelInfo: ModelInfoDto }> {
    return this.llmRouter.generate({
      schema: QueryIntentSchema,
      system: QUERY_PARSER_SYSTEM_PROMPT,
      input,
      promptVersion: 'query-parser.v1',
      temperature: 0,
    });
  }

  async analyzeReviews(
    excerpts: ReviewExcerptInputDto[],
    validEvidenceIds: ReadonlySet<string>,
  ): Promise<{ data: ReviewAnalysisDto; modelInfo: ModelInfoDto }> {
    const { data: raw, modelInfo } = await this.llmRouter.generate({
      schema: ReviewAnalysisSchema,
      system: REVIEW_ANALYZER_SYSTEM_PROMPT,
      input: { excerpts },
      promptVersion: 'review-analyzer.v1',
      temperature: 0.1,
    });

    const filterIds = (ids: string[]) =>
      ids.filter((id) => validEvidenceIds.has(id));

    return {
      modelInfo,
      data: {
        overallSentiment: raw.overallSentiment,
        themes: raw.themes
          .map((t) => ({ ...t, evidenceIds: filterIds(t.evidenceIds) }))
          .filter((t) => t.evidenceIds.length > 0),
        pros: raw.pros
          .map((p) => ({ ...p, evidenceIds: filterIds(p.evidenceIds) }))
          .filter((p) => p.evidenceIds.length > 0),
        cons: raw.cons
          .map((c) => ({ ...c, evidenceIds: filterIds(c.evidenceIds) }))
          .filter((c) => c.evidenceIds.length > 0),
        issueClusters: raw.issueClusters
          .map((ic) => ({ ...ic, evidenceIds: filterIds(ic.evidenceIds) }))
          .filter((ic) => ic.evidenceIds.length > 0),
      },
    };
  }

  async compareAlternatives(
    candidates: AlternativeCandidateInputDto[],
    validEvidenceIds: ReadonlySet<string>,
  ): Promise<{ data: AlternativeEngineOutputDto; modelInfo: ModelInfoDto }> {
    const { data: raw, modelInfo } = await this.llmRouter.generate({
      schema: AlternativeEngineOutputSchema,
      system: ALTERNATIVE_ENGINE_SYSTEM_PROMPT,
      input: { candidates },
      promptVersion: 'alternative-engine.v1',
      temperature: 0.1,
    });

    return {
      modelInfo,
      data: {
        alternatives: raw.alternatives.map((alt) => ({
          ...alt,
          evidenceIds: alt.evidenceIds.filter((id) => validEvidenceIds.has(id)),
        })),
      },
    };
  }

  async synthesizeReport(
    verifiedContext: Record<string, unknown>,
    validEvidenceIds: ReadonlySet<string>,
  ): Promise<{ data: ResearchSynthesizerOutputDto; modelInfo: ModelInfoDto }> {
    const { data: raw, modelInfo } = await this.llmRouter.generate({
      schema: ResearchSynthesizerOutputSchema,
      system: RESEARCH_SYNTHESIZER_SYSTEM_PROMPT,
      input: verifiedContext,
      promptVersion: 'research-synthesizer.v1',
      temperature: 0.1,
    });

    return {
      modelInfo,
      data: this.evidenceGate.applyReportGate(raw, validEvidenceIds),
    };
  }

  async answerFollowUp(
    question: string,
    sessionEvidence: EvidenceRecordDto[],
  ): Promise<{ data: FollowUpOutputDto; modelInfo: ModelInfoDto }> {
    const validIds = new Set(sessionEvidence.map((e) => e.id));
    const { data: raw, modelInfo } = await this.llmRouter.generate({
      schema: FollowUpOutputSchema,
      system: FOLLOW_UP_SYSTEM_PROMPT,
      input: { question, evidence: sessionEvidence },
      promptVersion: 'follow-up.v1',
      temperature: 0.1,
    });

    return {
      modelInfo,
      data: this.evidenceGate.applyFollowUpGate(raw, validIds),
    };
  }

  async ensureProductEmbedding(
    productId: string,
    text: string,
  ): Promise<EmbeddingDto> {
    const textHash = createHash('sha256').update(text).digest('hex');
    const existing = await this.embeddingRepository.findByOwnerAndModel(
      'PRODUCT',
      productId,
      PRODUCT_EMBEDDING_MODEL,
    );

    if (existing && existing.textHash === textHash) {
      return existing;
    }

    const [vector] = await this.llmRouter.embed([text]);
    if (!vector || vector.length === 0) {
      throw new AiProviderError('Embedding provider returned an empty vector');
    }

    return this.embeddingRepository.upsert({
      ownerType: 'PRODUCT',
      ownerId: productId,
      model: PRODUCT_EMBEDDING_MODEL,
      textHash,
      vector,
    });
  }
}
