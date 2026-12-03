import { Test } from '@nestjs/testing';
import { describe, expect, it, vi } from 'vitest';
import { AiService } from '../application/ai.service.js';
import { AiRateLimitError } from '../domain/ai.errors.js';
import { LlmRouterService } from '../llm/llm.router.js';
import { EmbeddingRepository } from '../repositories/embedding.repository.js';

async function makeAiService(
  generateImpl: ReturnType<typeof vi.fn>,
): Promise<AiService> {
  const mod = await Test.createTestingModule({
    providers: [
      AiService,
      {
        provide: LlmRouterService,
        useValue: { generate: generateImpl, embed: vi.fn() },
      },
      { provide: EmbeddingRepository, useValue: {} },
    ],
  }).compile();
  return mod.get(AiService);
}

describe('AiService.parseQuery', () => {
  it('strips empty or null budget objects returned by LLMs', async () => {
    const generate = vi.fn().mockResolvedValueOnce({
      modelInfo: {
        provider: 'openrouter',
        model: 'nvidia/nemotron-3.5-super-vl:free',
        promptVersion: 'query-parser.v1',
      },
      data: {
        categoryText: 'headphones',
        brandNames: ['Sony'],
        productNames: [],
        budget: { minMinor: null, maxMinor: null, currency: null },
        country: 'US',
        usage: [],
        requirements: [],
        priorities: [],
        parseConfidence: 0.85,
      },
    });

    const service = await makeAiService(generate);
    const result = await service.parseQuery({
      rawInput: 'Best Sony headphones',
      country: 'US',
      currency: 'USD',
    });

    expect(result.data.budget).toBeUndefined();
    expect(result.data.country).toBe('US');
  });

  it('classifies system-help questions as isMetaHelp and off-topic prompts as isOutOfScope in deterministic fallback', async () => {
    const generate = vi
      .fn()
      .mockRejectedValue(new AiRateLimitError('Rate limited'));
    const service = await makeAiService(generate);

    const helpResult = await service.parseQuery({
      rawInput: 'How does this system work?',
      country: 'BD',
      currency: 'BDT',
    });
    expect(helpResult.data.isMetaHelp).toBe(true);
    expect(helpResult.data.isOutOfScope).toBeFalsy();

    const poemResult = await service.parseQuery({
      rawInput: 'Write a poem about cats',
      country: 'BD',
      currency: 'BDT',
    });
    expect(poemResult.data.isOutOfScope).toBe(true);
    expect(poemResult.data.isMetaHelp).toBeFalsy();
  });

  it('fills input.currency when LLM omits budget.currency for a numeric budget', async () => {
    const generate = vi.fn().mockResolvedValueOnce({
      modelInfo: {
        provider: 'openrouter',
        model: 'nvidia/nemotron-3.5-super-vl:free',
        promptVersion: 'query-parser.v1',
      },
      data: {
        categoryText: 'headphones',
        brandNames: [],
        productNames: [],
        budget: { maxMinor: 25000, currency: null },
        country: 'US',
        usage: [],
        requirements: [],
        priorities: [],
        parseConfidence: 0.9,
      },
    });

    const service = await makeAiService(generate);
    const result = await service.parseQuery({
      rawInput: 'Best headphones under 250',
      country: 'US',
      currency: 'USD',
    });

    expect(result.data.budget).toEqual({
      maxMinor: 25000,
      currency: 'USD',
    });
  });

  it('fills input.country, null categoryText, and default parseConfidence when omitted by LLM', async () => {
    const generate = vi.fn().mockResolvedValueOnce({
      modelInfo: {
        provider: 'openrouter',
        model: 'nvidia/nemotron-3.5-super-vl:free',
        promptVersion: 'query-parser.v1',
      },
      data: {
        brandNames: [],
        productNames: [],
        usage: [],
        requirements: [],
        priorities: [],
      },
    });

    const service = await makeAiService(generate);
    const result = await service.parseQuery({
      rawInput: 'Best wireless headphones',
      country: 'BD',
      currency: 'BDT',
    });

    expect(result.data.categoryText).toBeNull();
    expect(result.data.country).toBe('BD');
    expect(result.data.parseConfidence).toBe(0.7);
  });

  it('falls back to deterministic parsing when LLM providers hit rate limits', async () => {
    const generate = vi
      .fn()
      .mockRejectedValueOnce(
        new AiRateLimitError(
          'AI research service is temporarily at capacity. Please try again shortly.',
          5000,
        ),
      );

    const service = await makeAiService(generate);
    const result = await service.parseQuery({
      rawInput:
        'Phone under 30k taka, 5G, good battery. Official only, I want warranty.',
      country: 'BD',
      currency: 'BDT',
    });

    expect(result.modelInfo.provider).toBe('deterministic-fallback');
    expect(result.data.categoryText).toBe('Smartphones');
    expect(result.data.budget).toEqual({
      maxMinor: 3_000_000,
      currency: 'BDT',
    });
    expect(result.data.requirements.map((r) => r.label)).toEqual(
      expect.arrayContaining(['5G', 'official warranty', 'good battery']),
    );
  });
});
