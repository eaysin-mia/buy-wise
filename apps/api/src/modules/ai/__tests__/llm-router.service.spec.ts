import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import type { ApiEnv } from '#infra/env.js';
import {
  AiOutputInvalidError,
  AiProviderError,
  AiRateLimitError,
  EmbeddingUnavailableError,
} from '../domain/ai.errors.js';
import {
  parseAndValidateLlmJson,
  stripMarkdownFences,
  toGeminiResponseSchema,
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

  it('converts Zod schema to Gemini responseSchema without $schema or additionalProperties', () => {
    const nested = z.object({
      items: z.array(z.object({ id: z.string() })),
    });
    const converted = toGeminiResponseSchema(nested);
    expect(converted).not.toHaveProperty('$schema');
    expect(converted).not.toHaveProperty('additionalProperties');
    const items = (converted['properties'] as Record<string, unknown>)[
      'items'
    ] as Record<string, unknown>;
    expect(items['items']).not.toHaveProperty('additionalProperties');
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

  it('sends responseSchema and AbortSignal in GeminiProvider and normalizes network errors', async () => {
    const config = new ConfigService<ApiEnv, true>({
      GEMINI_API_KEY: 'test-gemini-key',
    });
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            candidates: [{ content: { parts: [{ text: '{"ok":true}' }] } }],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      .mockRejectedValueOnce(new TypeError('fetch failed'));
    vi.stubGlobal('fetch', fetchMock);

    const provider = new GeminiProvider(config);
    const result = await provider.generate({
      schema: z.object({ ok: z.boolean() }),
      system: 'test',
      input: {},
      promptVersion: 'v1',
    });
    expect(result.data).toEqual({ ok: true });
    expect(result.modelInfo.model).toBe('gemini-3.5-flash-lite');

    const firstCallInit = fetchMock.mock.calls[0]?.[1] as RequestInit;
    expect(firstCallInit.signal).toBeInstanceOf(AbortSignal);
    const body = JSON.parse(firstCallInit.body as string) as {
      generationConfig: Record<string, unknown>;
    };
    expect(body.generationConfig['responseSchema']).toBeDefined();

    await expect(
      provider.generate({
        schema: z.object({ ok: z.boolean() }),
        system: 'test',
        input: {},
        promptVersion: 'v1',
      }),
    ).rejects.toMatchObject({
      retryable: true,
    } satisfies Partial<AiProviderError>);
  });

  it('falls back to plain JSON mode in GeminiProvider when responseSchema triggers 400', async () => {
    const config = new ConfigService<ApiEnv, true>({
      GEMINI_API_KEY: 'test-gemini-key',
    });
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response('bad schema', { status: 400 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            candidates: [{ content: { parts: [{ text: '{"ok":true}' }] } }],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );
    vi.stubGlobal('fetch', fetchMock);

    const provider = new GeminiProvider(config);
    const result = await provider.generate({
      schema: z.object({ ok: z.boolean() }),
      system: 'test',
      input: {},
      promptVersion: 'v1',
    });

    expect(result.data).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const secondCallInit = fetchMock.mock.calls[1]?.[1] as
      RequestInit | undefined;
    const secondRawBody =
      typeof secondCallInit?.body === 'string' ? secondCallInit.body : '{}';
    const secondBody = JSON.parse(secondRawBody) as {
      generationConfig: Record<string, unknown>;
    };
    expect(secondBody.generationConfig['responseSchema']).toBeUndefined();
  });

  it('normalizes network errors into retryable AiProviderError in OpenAiCompatibleProvider', async () => {
    const config = new ConfigService<ApiEnv, true>({
      FALLBACK_LLM_API_KEY: 'test-fallback-key',
      FALLBACK_LLM_BASE_URL: 'https://api.groq.com/openai/v1',
      FALLBACK_LLM_MODEL: 'llama-3.3-70b-versatile',
    });
    vi.stubGlobal(
      'fetch',
      vi.fn().mockRejectedValue(new TypeError('network down')),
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
      retryable: true,
    } satisfies Partial<AiProviderError>);
  });

  it('falls back to plain JSON mode in GeminiProvider when responseSchema triggers 400', async () => {
    const config = new ConfigService<ApiEnv, true>({
      GEMINI_API_KEY: 'test-gemini-key',
    });
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response('bad schema', { status: 400 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            candidates: [{ content: { parts: [{ text: '{"ok":true}' }] } }],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );
    vi.stubGlobal('fetch', fetchMock);

    const provider = new GeminiProvider(config);
    const result = await provider.generate({
      schema: z.object({ ok: z.boolean() }),
      system: 'test',
      input: {},
      promptVersion: 'v1',
    });

    expect(result.data).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const secondCallInit = fetchMock.mock.calls[1]?.[1] as
      RequestInit | undefined;
    const secondRawBody =
      typeof secondCallInit?.body === 'string' ? secondCallInit.body : '{}';
    const secondBody = JSON.parse(secondRawBody) as {
      generationConfig: Record<string, unknown>;
    };
    expect(secondBody.generationConfig['responseSchema']).toBeUndefined();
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
          model: 'gemini-3.5-flash-lite',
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

  it('skips provider calls when the remaining execution budget is insufficient', async () => {
    const primaryGenerate = vi.fn();
    const fallbackGenerate = vi.fn();
    const primary = createMockPort('gemini', { generate: primaryGenerate });
    const fallback = createMockPort('openai-compatible-fallback', {
      generate: fallbackGenerate,
    });
    const router = new LlmRouterService(primary, fallback);

    await expect(
      router.generate({
        schema,
        system: 'test',
        input: { query: 'phone' },
        promptVersion: 'test.v1',
        timeoutMs: 500,
      }),
    ).rejects.toMatchObject({
      retryable: false,
    } satisfies Partial<AiProviderError>);
    expect(primaryGenerate).not.toHaveBeenCalled();
    expect(fallbackGenerate).not.toHaveBeenCalled();
  });

  it('throws EmbeddingUnavailableError without calling fallback when primary embed fails', async () => {
    const noopSleep = vi.fn(async () => {});
    const primaryEmbed = vi
      .fn()
      .mockRejectedValue(
        new AiProviderError('Service down', { retryable: true }),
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

  it('retries fallback provider on transient errors and falls back on AiOutputInvalidError', async () => {
    const noopSleep = vi.fn(async () => {});
    const warnSpy = vi
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => {});

    const primaryGenerate = vi
      .fn()
      .mockRejectedValue(new AiOutputInvalidError('Malformed JSON'));
    const fallbackGenerate = vi
      .fn()
      .mockRejectedValueOnce(new AiProviderError('502', { retryable: true }))
      .mockResolvedValueOnce({
        data: { ok: true },
        modelInfo: {
          provider: 'openrouter',
          model: 'test-model',
          promptVersion: 'test.v1',
        },
      });

    const primary = createMockPort('gemini', { generate: primaryGenerate });
    const fallback = createMockPort('openrouter', {
      generate: fallbackGenerate,
    });

    const router = new LlmRouterService(primary, fallback, noopSleep);
    const result = await router.generate({
      schema,
      system: 'test',
      input: { query: 'laptop' },
      promptVersion: 'test.v1',
    });

    expect(result.data).toEqual({ ok: true });
    expect(primaryGenerate).toHaveBeenCalledTimes(4);
    expect(fallbackGenerate).toHaveBeenCalledTimes(2);
    warnSpy.mockRestore();
  });

  it('falls back immediately without retrying primary on non-retryable AiProviderError (e.g. 403)', async () => {
    const noopSleep = vi.fn(async () => {});
    const warnSpy = vi
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => {});

    const primaryGenerate = vi
      .fn()
      .mockRejectedValue(
        new AiProviderError('Upstream 403', { retryable: false }),
      );
    const fallbackGenerate = vi.fn().mockResolvedValue({
      data: { ok: true },
      modelInfo: {
        provider: 'openrouter',
        model: 'test-model',
        promptVersion: 'test.v1',
      },
    });

    const primary = createMockPort('gemini', { generate: primaryGenerate });
    const fallback = createMockPort('openrouter', {
      generate: fallbackGenerate,
    });

    const router = new LlmRouterService(primary, fallback, noopSleep);
    const result = await router.generate({
      schema,
      system: 'test',
      input: { query: 'laptop' },
      promptVersion: 'test.v1',
    });

    expect(result.data).toEqual({ ok: true });
    expect(primaryGenerate).toHaveBeenCalledTimes(1);
    expect(noopSleep).not.toHaveBeenCalled();
    expect(fallbackGenerate).toHaveBeenCalledTimes(1);
    warnSpy.mockRestore();
  });

  it('streams text deltas and falls back on primary pre-chunk error with telemetry', async () => {
    const warnSpy = vi
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => {});

    const primary = createMockPort('gemini', {
      streamText() {
        return {
          [Symbol.asyncIterator]() {
            return {
              next() {
                return Promise.reject(
                  new AiProviderError('Upstream 403', { retryable: false }),
                );
              },
            };
          },
        };
      },
    });
    const fallback = createMockPort('openrouter', {
      async *streamText() {
        yield 'Hello ';
        yield 'world!';
      },
    });

    const router = new LlmRouterService(primary, fallback);
    const chunks: string[] = [];
    for await (const delta of router.streamText({
      system: 'sys',
      input: { q: 'hi' },
      promptVersion: 'follow-up.v1',
    })) {
      chunks.push(delta);
    }

    expect(chunks.join('')).toBe('Hello world!');
    expect(warnSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        event: 'llm_primary_bypass',
        provider: 'gemini',
        fallbackUsed: true,
      }),
    );
    warnSpy.mockRestore();
  });
});
