import { ConfigService } from '@nestjs/config';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import type { ApiEnv } from '#infra/env.js';
import {
  AiProviderError,
  AiProviderUnavailableError,
  AiRateLimitError,
} from '#modules/ai/domain/ai.errors.js';
import { OpenRouterProvider } from '../llm/providers/openrouter.provider.js';

const OutputSchema = z.object({ ok: z.boolean() });

function makeConfig(values: Partial<ApiEnv>): ConfigService<ApiEnv, true> {
  return new ConfigService<ApiEnv, true>({
    WEB_ORIGIN: 'http://localhost:3000',
    OPENROUTER_MODEL: 'nvidia/nemotron-3.5-super-vl:free',
    ...values,
  });
}

describe('OpenRouterProvider', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('reports unconfigured when OPENROUTER_API_KEY is missing', async () => {
    const provider = new OpenRouterProvider(makeConfig({}));
    expect(provider.isConfigured()).toBe(false);

    await expect(
      provider.generate({
        schema: OutputSchema,
        system: 'sys',
        input: { query: 'test' },
        promptVersion: 'v1',
      }),
    ).rejects.toThrow(AiProviderUnavailableError);
  });

  it('parses valid JSON response from OpenRouter chat completions', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: '{"ok":true}' } }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const provider = new OpenRouterProvider(
      makeConfig({ OPENROUTER_API_KEY: 'sk-or-v1-test' }),
    );
    expect(provider.isConfigured()).toBe(true);

    const result = await provider.generate({
      schema: OutputSchema,
      system: 'sys',
      input: { query: 'test' },
      promptVersion: 'v1',
    });

    expect(result.data).toEqual({ ok: true });
    expect(result.modelInfo).toEqual({
      provider: 'openrouter',
      model: 'nvidia/nemotron-3.5-super-vl:free',
      promptVersion: 'v1',
    });
  });

  it('normalizes 429 Retry-After into AiRateLimitError and 402/404 into non-retryable AiProviderError', async () => {
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response('rate limited', {
          status: 429,
          headers: { 'retry-after': '3' },
        }),
      )
      .mockResolvedValueOnce(new Response('payment required', { status: 402 }))
      .mockResolvedValueOnce(new Response('not found', { status: 404 }));

    const provider = new OpenRouterProvider(
      makeConfig({ OPENROUTER_API_KEY: 'sk-or-v1-test' }),
    );

    await expect(
      provider.generate({
        schema: OutputSchema,
        system: 'sys',
        input: {},
        promptVersion: 'v1',
      }),
    ).rejects.toMatchObject({
      retryAfterMs: 3000,
      message:
        'AI research service is temporarily at capacity. Please try again shortly.',
    } satisfies Partial<AiRateLimitError>);

    await expect(
      provider.generate({
        schema: OutputSchema,
        system: 'sys',
        input: {},
        promptVersion: 'v1',
      }),
    ).rejects.toMatchObject({
      retryable: false,
    } satisfies Partial<AiProviderError>);

    await expect(
      provider.generate({
        schema: OutputSchema,
        system: 'sys',
        input: {},
        promptVersion: 'v1',
      }),
    ).rejects.toMatchObject({
      retryable: false,
    } satisfies Partial<AiProviderError>);
  });

  it('rejects embed() calls to prevent cross-provider embedding drift', async () => {
    const provider = new OpenRouterProvider(
      makeConfig({ OPENROUTER_API_KEY: 'sk-or-v1-test' }),
    );
    await expect(provider.embed(['hello'])).rejects.toThrow(
      AiProviderUnavailableError,
    );
  });
});
