import { createHash } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { CountryCodeSchema, CurrencyCodeSchema } from '@buywise/dtos';
import {
  type AlternativeCandidateInputDto,
  type AlternativeEngineOutputDto,
  AlternativeEngineOutputSchema,
  type EmbeddingDto,
  type FollowUpOutputDto,
  FollowUpOutputSchema,
  type ModelInfoDto,
  type QueryIntentDto,
  QueryIntentSchema,
  type QueryParserInputDto,
  type ResearchSynthesizerInputDto,
  type ResearchSynthesizerOutputDto,
  ResearchSynthesizerOutputSchema,
  type ReviewAnalysisDto,
  ReviewAnalysisSchema,
  type ReviewExcerptInputDto,
  SuggestedClarificationSchema,
  type SynthesizedClaimDto,
} from '@buywise/dtos/ai';
import { z } from 'zod';
import type { EvidenceRecordDto } from '@buywise/dtos/evidence';
import {
  AiProviderError,
  AiQuotaExceededError,
  AiRateLimitError,
  EmbeddingUnavailableError,
} from '../domain/ai.errors.js';
import { buildDeterministicQueryIntent } from '../domain/query-fallback.parser.js';
import {
  applyFollowUpGate,
  applyReportGate,
  enforceClaim,
  injectVerifiedNumbers,
} from '../domain/evidence-gate.rules.js';
import { LlmRouterService } from '../llm/llm.router.js';
import { ALTERNATIVE_ENGINE_SYSTEM_PROMPT } from '../prompts/alternative-engine.prompt.js';
import {
  FOLLOW_UP_STREAM_SYSTEM_PROMPT,
  FOLLOW_UP_SYSTEM_PROMPT,
} from '../prompts/follow-up.prompt.js';
import { QUERY_PARSER_SYSTEM_PROMPT } from '../prompts/query-parser.prompt.js';
import { RESEARCH_SYNTHESIZER_SYSTEM_PROMPT } from '../prompts/research-synthesizer.prompt.js';
import { REVIEW_ANALYZER_SYSTEM_PROMPT } from '../prompts/review-analyzer.prompt.js';
import { EmbeddingRepository } from '../repositories/embedding.repository.js';

export const REGISTERED_DAILY_RESEARCH_QUOTA = 20;
export const GUEST_HOURLY_RESEARCH_QUOTA = 5;
const PRODUCT_EMBEDDING_MODEL = 'text-embedding-004';

function filterItemsByEvidence<T extends { evidenceIds: string[] }>(
  items: T[],
  validEvidenceIds: ReadonlySet<string>,
): T[] {
  return items
    .map((item) => ({
      ...item,
      evidenceIds: item.evidenceIds.filter((id) => validEvidenceIds.has(id)),
    }))
    .filter((item) => item.evidenceIds.length > 0);
}

const RawQueryIntentSchema = QueryIntentSchema.extend({
  categoryText: z.string().min(1).nullable().optional(),
  country: CountryCodeSchema.nullable().optional(),
  parseConfidence: z.number().min(0).max(1).nullable().optional(),
  isOutOfScope: z.boolean().nullable().optional(),
  isMetaHelp: z.boolean().nullable().optional(),
  budget: z
    .object({
      minMinor: z.number().int().nonnegative().nullable().optional(),
      maxMinor: z.number().int().nonnegative().nullable().optional(),
      currency: CurrencyCodeSchema.nullable().optional(),
    })
    .nullable()
    .optional(),
  clarifications: z
    .array(SuggestedClarificationSchema)
    .max(3)
    .nullable()
    .optional(),
});

@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);

  constructor(
    private readonly llmRouter: LlmRouterService,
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

  enforceClaim(
    claim: SynthesizedClaimDto,
    validEvidenceIds: ReadonlySet<string>,
  ): SynthesizedClaimDto {
    return enforceClaim(claim, validEvidenceIds);
  }

  injectVerifiedNumbers(
    text: string,
    verifiedNumbers: Record<string, string | number>,
  ): string {
    return injectVerifiedNumbers(text, verifiedNumbers);
  }

  async parseQuery(
    input: QueryParserInputDto,
  ): Promise<{ data: QueryIntentDto; modelInfo: ModelInfoDto }> {
    let raw: z.infer<typeof RawQueryIntentSchema>;
    let modelInfo: ModelInfoDto;
    try {
      const generated = await this.llmRouter.generate({
        schema: RawQueryIntentSchema,
        system: QUERY_PARSER_SYSTEM_PROMPT,
        input,
        promptVersion: 'query-parser.v1',
        temperature: 0,
      });
      raw = generated.data;
      modelInfo = generated.modelInfo;
    } catch (error) {
      if (
        error instanceof AiRateLimitError ||
        error instanceof AiProviderError
      ) {
        this.logger.warn(
          {
            event: 'query_parser_deterministic_fallback',
            reason: error.message,
          },
          'Falling back to deterministic query parser due to LLM unavailability',
        );
        return buildDeterministicQueryIntent(input);
      }
      throw error;
    }

    const minMinor =
      typeof raw.budget?.minMinor === 'number'
        ? raw.budget.minMinor
        : undefined;
    const maxMinor =
      typeof raw.budget?.maxMinor === 'number'
        ? raw.budget.maxMinor
        : undefined;
    const normalizedBudget =
      minMinor !== undefined || maxMinor !== undefined
        ? {
            ...(minMinor !== undefined ? { minMinor } : {}),
            ...(maxMinor !== undefined ? { maxMinor } : {}),
            currency: raw.budget?.currency ?? input.currency,
          }
        : undefined;

    const isMetaHelp = Boolean(raw.isMetaHelp);
    const isOutOfScope = !isMetaHelp && Boolean(raw.isOutOfScope);

    return {
      modelInfo,
      data: QueryIntentSchema.parse({
        ...raw,
        categoryText: raw.categoryText ?? null,
        country: raw.country ?? input.country,
        parseConfidence: raw.parseConfidence ?? 0.7,
        ...(isMetaHelp ? { isMetaHelp: true } : {}),
        ...(isOutOfScope ? { isOutOfScope: true } : {}),
        ...(raw.clarifications ? { clarifications: raw.clarifications } : {}),
        budget: normalizedBudget,
      }),
    };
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

    return {
      modelInfo,
      data: {
        overallSentiment: raw.overallSentiment,
        themes: filterItemsByEvidence(raw.themes, validEvidenceIds),
        pros: filterItemsByEvidence(raw.pros, validEvidenceIds),
        cons: filterItemsByEvidence(raw.cons, validEvidenceIds),
        issueClusters: filterItemsByEvidence(
          raw.issueClusters,
          validEvidenceIds,
        ),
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
    verifiedContext: ResearchSynthesizerInputDto,
    validEvidenceIds: ReadonlySet<string>,
    verifiedNumbers?: Record<string, string | number>,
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
      data: applyReportGate(raw, validEvidenceIds, verifiedNumbers),
    };
  }

  async answerFollowUp(
    question: string,
    sessionEvidence: EvidenceRecordDto[],
    verifiedNumbers?: Record<string, string | number>,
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
      data: applyFollowUpGate(raw, validIds, verifiedNumbers),
    };
  }

  async *streamFollowUpAnswer(
    question: string,
    sessionEvidence: EvidenceRecordDto[],
    verifiedNumbers?: Record<string, string | number>,
    signal?: AbortSignal,
  ): AsyncGenerator<string> {
    yield* this.llmRouter.streamText({
      system: FOLLOW_UP_STREAM_SYSTEM_PROMPT,
      input: {
        question,
        evidence: sessionEvidence,
        ...(verifiedNumbers ? { verifiedNumbers } : {}),
      },
      promptVersion: 'follow-up-stream.v1',
      temperature: 0.2,
      signal,
    });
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
      throw new EmbeddingUnavailableError(
        'Embedding provider returned an empty vector',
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
