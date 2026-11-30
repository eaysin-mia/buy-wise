import { HttpStatus, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import type { ApiEnv } from '#infra/env.js';
import {
  AiOutputInvalidError,
  AiProviderError,
  AiRateLimitError,
  EmbeddingUnavailableError,
} from '../ai.errors.js';
import {
  parseAndValidateLlmJson,
  stripMarkdownFences,
} from '../llm/llm.helpers.js';
import type { LlmPort } from '../llm/llm.port.js';
import { LlmRouterService } from '../llm/llm.router.js';
import { GeminiProvider } from '../llm/providers/gemini.provider.js';
import { OpenAiCompatibleProvider } from '../llm/providers/openai-compatible.provider.js';

function createMockPort(
  name: string,
  overrides: Partial<LlmPort> = {},
): LlmPort {
  return {
    name,
    isConfigured: () => true,
    generate: vi.fn(),
    embed: vi.fn(),
    ...overrides,
  };
}

describe('stripMarkdownFences & parseAndValidateLlmJson', () => {
  const schema = z.object({ ok: z.boolean() });

  it('strips ```json fences before parsing', () => {
    const raw = '```json\n{"ok":true}\n```';
    expect(stripMarkdownFences(raw)).toBe('{"ok":true}');
    expect(parseAndValidateLlmJson(raw, schema, 'Test')).toEqual({ ok: true });
  });

  it('leaves plain JSON unchanged', () => {
    const raw = '{"ok":false}';
    expect(stripMarkdownFences(raw)).toBe(raw);
    expect(parseAndValidateLlmJson(raw, schema, 'Test')).toEqual({ ok: false });
  });

  it('throws AiOutputInvalidError on invalid JSON or schema mismatch', () => {
    expect(() =>
      parseAndValidateLlmJson('```json\n{bad\n```', schema, 'Test'),
    ).toThrow(AiOutputInvalidError);
    expect(() =>
      parseAndValidateLlmJson('{"ok":"not-a-bool"}', schema, 'Test'),
    ).toThrow(AiOutputInvalidError);
  });
});

describe('Provider Retry-After & Error Normalization', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('throws AiRateLimitError with retryAfterMs on 429 in GeminiProvider', async () => {
    const config = new ConfigService<ApiEnv, true>({
      GEMINI_API_KEY: 'test-gemini-key',
    });
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response('rate limited', {
            status: 429,
            headers: { 'Retry-After': '5' },
          }),
      ),
    );

    const provider = new GeminiProvider(config);
    await expect(
      provider.generate({
        schema: z.object({ ok: z.boolean() }),
        system: 'test',
        input: {},
        promptVersion: 'v1',
      }),
    ).rejects.toMatchObject({
      retryAfterMs: 5000,
    });
    await expect(
      provider.generate({
        schema: z.object({ ok: z.boolean() }),
        system: 'test',
        input: {},
        promptVersion: 'v1',
      }),
    ).rejects.toThrow(AiRateLimitError);
  });

  it('leaves retryAfterMs undefined when Retry-After header is absent in OpenAiCompatibleProvider', async () => {
    const config = new ConfigService<ApiEnv, true>({
      FALLBACK_LLM_API_KEY: 'test-fallback-key',
      FALLBACK_LLM_BASE_URL: 'https://api.groq.com/openai/v1',
      FALLBACK_LLM_MODEL: 'llama-3.3-70b-versatile',
    });
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('rate limited', { status: 429 })),
    );

    const provider = new OpenAiCompatibleProvider(config);
    await expect(
      provider.generate({
        schema: z.object({ ok: z.boolean() }),
        system: 'test',
        input: {},
        promptVersion: 'v1',
      }),
    ).rejects.toMatchObject({
      retryAfterMs: undefined,
    });
  });
});

describe('LlmRouterService', () => {
  const schema = z.object({ ok: z.boolean() });

  it('retries 429 responses with exponential backoff and falls back with structured telemetry', async () => {
    const noopSleep = vi.fn(async () => {});
    const warnSpy = vi
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => {});

    const primaryGenerate = vi
      .fn()
      .mockRejectedValue(new AiRateLimitError('Rate limited'));
    const fallbackGenerate = vi.fn().mockResolvedValue({
      data: { ok: true },
      modelInfo: {
        provider: 'openai-compatible-fallback',
        model: 'llama-3.3-70b-versatile',
        promptVersion: 'test.v1',
      },
    });

    const primary = createMockPort('gemini', { generate: primaryGenerate });
    const fallback = createMockPort('openai-compatible-fallback', {
      generate: fallbackGenerate,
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
    expect(primaryGenerate).toHaveBeenCalledTimes(4);
    expect(noopSleep).toHaveBeenNthCalledWith(1, 500);
    expect(noopSleep).toHaveBeenNthCalledWith(2, 1000);
    expect(noopSleep).toHaveBeenNthCalledWith(3, 2000);
    expect(fallbackGenerate).toHaveBeenCalledTimes(1);
    expect(warnSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        event: 'llm_primary_bypass',
        provider: 'gemini',
        fallbackUsed: true,
      }),
    );

    warnSpy.mockRestore();
  });

  it('uses retryAfterMs instead of exponential backoff when present', async () => {
    const noopSleep = vi.fn(async () => {});
    const primaryGenerate = vi
      .fn()
      .mockRejectedValueOnce(new AiRateLimitError('Rate limited', 5000))
      .mockResolvedValueOnce({
        data: { ok: true },
        modelInfo: {
          provider: 'gemini',
          model: 'gemini-2.5-flash',
          promptVersion: 'test.v1',
        },
      });

    const primary = createMockPort('gemini', { generate: primaryGenerate });
    const fallback = createMockPort('openai-compatible-fallback');

    const router = new LlmRouterService(primary, fallback, noopSleep);
    const result = await router.generate({
      schema,
      system: 'test',
      input: { query: 'phone' },
      promptVersion: 'test.v1',
    });

    expect(result.data).toEqual({ ok: true });
    expect(noopSleep).toHaveBeenCalledTimes(1);
    expect(noopSleep).toHaveBeenCalledWith(5000);
  });

  it('throws EmbeddingUnavailableError without calling fallback when primary embed fails', async () => {
    const noopSleep = vi.fn(async () => {});
    const primaryEmbed = vi
      .fn()
      .mockRejectedValue(
        new AiProviderError('Service down', HttpStatus.BAD_GATEWAY, true),
      );
    const fallbackEmbed = vi.fn();

    const primary = createMockPort('gemini', { embed: primaryEmbed });
    const fallback = createMockPort('openai-compatible-fallback', {
      embed: fallbackEmbed,
    });

    const router = new LlmRouterService(primary, fallback, noopSleep);
    await expect(router.embed(['hello'])).rejects.toThrow(
      EmbeddingUnavailableError,
    );
    expect(fallbackEmbed).not.toHaveBeenCalled();
  });
});
