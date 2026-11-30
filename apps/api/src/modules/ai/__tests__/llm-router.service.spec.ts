import { ConfigService } from '@nestjs/config';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import type { ApiEnv } from '../../../infra/env.js';
import { GeminiProvider } from '../providers/gemini.provider.js';
import { LlmHttpError } from '../providers/llm-provider.interface.js';
import { LlmRouterService } from '../providers/llm-router.service.js';
import { OpenAiCompatibleProvider } from '../providers/openai-compatible.provider.js';

describe('LlmRouterService', () => {
  const schema = z.object({ ok: z.boolean() });
  const noopSleep = vi.fn(async () => {});

  it('retries 429 responses with exponential backoff and falls back with modelInfo', async () => {
    const config = new ConfigService<ApiEnv, true>({
      GEMINI_API_KEY: 'test-gemini-key',
      FALLBACK_LLM_API_KEY: 'test-fallback-key',
      FALLBACK_LLM_BASE_URL: 'https://api.groq.com/openai/v1',
      FALLBACK_LLM_MODEL: 'llama-3.3-70b-versatile',
    });

    const primary = new GeminiProvider(config);
    const fallback = new OpenAiCompatibleProvider(config);

    const primarySpy = vi
      .spyOn(primary, 'generate')
      .mockRejectedValue(new LlmHttpError(429, 'gemini', 'Rate limited'));
    const fallbackSpy = vi.spyOn(fallback, 'generate').mockResolvedValue({
      data: { ok: true },
      modelInfo: {
        provider: 'openai-compatible-fallback',
        model: 'llama-3.3-70b-versatile',
        promptVersion: 'test.v1',
      },
    });

    const router = new LlmRouterService(primary, fallback, noopSleep);
    const result = await router.generate({
      schema,
      system: 'test',
      input: { query: 'laptop' },
      promptVersion: 'test.v1',
    });

    expect(result).toEqual({
      data: { ok: true },
      modelInfo: {
        provider: 'openai-compatible-fallback',
        model: 'llama-3.3-70b-versatile',
        promptVersion: 'test.v1',
      },
    });
    expect(primarySpy).toHaveBeenCalledTimes(4);
    expect(noopSleep).toHaveBeenNthCalledWith(1, 500);
    expect(noopSleep).toHaveBeenNthCalledWith(2, 1000);
    expect(noopSleep).toHaveBeenNthCalledWith(3, 2000);
    expect(fallbackSpy).toHaveBeenCalledTimes(1);
  });
});
