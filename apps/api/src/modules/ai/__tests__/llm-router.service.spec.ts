import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import type { GeminiProvider } from '../providers/gemini.provider.js';
import { LlmHttpError } from '../providers/llm-provider.interface.js';
import { LlmRouterService } from '../providers/llm-router.service.js';
import type { OpenAiCompatibleProvider } from '../providers/openai-compatible.provider.js';

describe('LlmRouterService', () => {
  const schema = z.object({ ok: z.boolean() });
  const noopSleep = vi.fn(async () => {});

  it('retries 429 responses with exponential backoff and falls back on exhaustion', async () => {
    const primaryGenerate = vi.fn(async () => {
      throw new LlmHttpError(429, 'gemini', 'Rate limited');
    });
    const fallbackGenerate = vi.fn(async () => ({ ok: true }));

    const primary = {
      name: 'gemini',
      isConfigured: () => true,
      generate: primaryGenerate,
      embed: vi.fn(),
    } as unknown as GeminiProvider;

    const fallback = {
      name: 'openai-compatible-fallback',
      isConfigured: () => true,
      generate: fallbackGenerate,
      embed: vi.fn(),
    } as unknown as OpenAiCompatibleProvider;

    const router = new LlmRouterService(primary, fallback, noopSleep);
    const result = await router.generate({
      schema,
      system: 'test',
      input: { query: 'laptop' },
    });

    expect(result).toEqual({ ok: true });
    expect(primaryGenerate).toHaveBeenCalledTimes(4);
    expect(noopSleep).toHaveBeenNthCalledWith(1, 500);
    expect(noopSleep).toHaveBeenNthCalledWith(2, 1000);
    expect(noopSleep).toHaveBeenNthCalledWith(3, 2000);
    expect(fallbackGenerate).toHaveBeenCalledTimes(1);
  });
});
