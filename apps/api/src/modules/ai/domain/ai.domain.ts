import { createHash } from 'node:crypto';
import { HttpStatus, Injectable } from '@nestjs/common';
import {
  type AlternativeCandidateInputDto,
  type AlternativeEngineOutputDto,
  AlternativeEngineOutputSchema,
  type EmbeddingDto,
  type FollowUpOutputDto,
  FollowUpOutputSchema,
  QueryIntentSchema,
  type QueryIntentDto,
  type QueryParserInputDto,
  type ResearchSynthesizerOutputDto,
  ResearchSynthesizerOutputSchema,
  type ReviewAnalysisDto,
  ReviewAnalysisSchema,
  type ReviewExcerptInputDto,
} from '@buywise/dtos/ai';
import { ErrorCode } from '@buywise/dtos/common';
import type { EvidenceRecordDto } from '@buywise/dtos/evidence';
import { DomainError } from '../../../infra/http/http-exception.filter.js';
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
      throw new DomainError(
        ErrorCode.AI_QUOTA_EXCEEDED,
        params.isAnonymous
          ? `Guest research limit reached (${limit}/hour)`
          : `Daily research limit reached (${limit}/day)`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  async parseQuery(input: QueryParserInputDto): Promise<QueryIntentDto> {
    return this.llmRouter.generate({
      schema: QueryIntentSchema,
      system: QUERY_PARSER_SYSTEM_PROMPT,
      input,
      temperature: 0,
    });
  }

  async analyzeReviews(
    excerpts: ReviewExcerptInputDto[],
    validEvidenceIds: ReadonlySet<string>,
  ): Promise<ReviewAnalysisDto> {
    const raw = await this.llmRouter.generate({
      schema: ReviewAnalysisSchema,
      system: REVIEW_ANALYZER_SYSTEM_PROMPT,
      input: { excerpts },
      temperature: 0.1,
    });

    const filterIds = (ids: string[]) =>
      ids.filter((id) => validEvidenceIds.has(id));

    return {
      overallSentiment: raw.overallSentiment,
      themes: raw.themes.map((t) => ({
        ...t,
        evidenceIds: filterIds(t.evidenceIds),
      })),
      pros: raw.pros.map((p) => ({
        ...p,
        evidenceIds: filterIds(p.evidenceIds),
      })),
      cons: raw.cons.map((c) => ({
        ...c,
        evidenceIds: filterIds(c.evidenceIds),
      })),
      issueClusters: raw.issueClusters.map((ic) => ({
        ...ic,
        evidenceIds: filterIds(ic.evidenceIds),
      })),
    };
  }

  async compareAlternatives(
    candidates: AlternativeCandidateInputDto[],
    validEvidenceIds: ReadonlySet<string>,
  ): Promise<AlternativeEngineOutputDto> {
    const raw = await this.llmRouter.generate({
      schema: AlternativeEngineOutputSchema,
      system: ALTERNATIVE_ENGINE_SYSTEM_PROMPT,
      input: { candidates },
      temperature: 0.1,
    });

    return {
      alternatives: raw.alternatives.map((alt) => ({
        ...alt,
        evidenceIds: alt.evidenceIds.filter((id) => validEvidenceIds.has(id)),
      })),
    };
  }

  async synthesizeReport(
    verifiedContext: Record<string, unknown>,
    validEvidenceIds: ReadonlySet<string>,
  ): Promise<ResearchSynthesizerOutputDto> {
    const raw = await this.llmRouter.generate({
      schema: ResearchSynthesizerOutputSchema,
      system: RESEARCH_SYNTHESIZER_SYSTEM_PROMPT,
      input: verifiedContext,
      temperature: 0.1,
    });

    return this.evidenceGate.applyReportGate(raw, validEvidenceIds);
  }

  async answerFollowUp(
    question: string,
    sessionEvidence: EvidenceRecordDto[],
  ): Promise<FollowUpOutputDto> {
    const validIds = new Set(sessionEvidence.map((e) => e.id));
    const raw = await this.llmRouter.generate({
      schema: FollowUpOutputSchema,
      system: FOLLOW_UP_SYSTEM_PROMPT,
      input: { question, evidence: sessionEvidence },
      temperature: 0.1,
    });

    return this.evidenceGate.applyFollowUpGate(raw, validIds);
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
      throw new DomainError(
        ErrorCode.AI_PROVIDER_ERROR,
        'Embedding provider returned an empty vector',
        HttpStatus.BAD_GATEWAY,
      );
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
