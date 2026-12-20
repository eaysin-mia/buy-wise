import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { z } from 'zod';
import type { ApiEnv } from '#infra/env.js';
import { parseRetryAfterMs } from '#infra/http/parse-retry-after.js';
import {
  AiProviderError,
  AiProviderUnavailableError,
  AiRateLimitError,
} from '#modules/ai/domain/ai.errors.js';
import {
  extractOpenAiSseDelta,
  fetchLlmWithTimeout,
  formatUntrustedInputBlock,
  parseAndValidateLlmJson,
  parseSseTextStream,
} from '../llm.helpers.js';
import type {
  GenerateArgs,
  GenerateResult,
  LlmPort,
  StreamTextArgs,
} from '../llm.port.js';

const OpenAiChatResponseSchema = z.object({
  choices: z
    .array(
      z.object({
        message: z
          .object({ content: z.string().nullable().optional() })
          .optional(),
      }),
    )
    .optional(),
});

@Injectable()
export class OpenAiCompatibleProvider implements LlmPort {
  readonly name = 'openai-compatible-fallback';
  private readonly logger = new Logger(OpenAiCompatibleProvider.name);

  constructor(private readonly config: ConfigService<ApiEnv, true>) {}

  isConfigured(): boolean {
    return Boolean(this.config.get('FALLBACK_LLM_API_KEY', { infer: true }));
  }

  async generate<T>(args: GenerateArgs<T>): Promise<GenerateResult<T>> {
    const apiKey = this.config.get('FALLBACK_LLM_API_KEY', { infer: true });
    if (!apiKey) {
      throw new AiProviderUnavailableError(
        'FALLBACK_LLM_API_KEY is not configured',
        true,
      );
    }

    const baseUrl = this.config
      .get('FALLBACK_LLM_BASE_URL', { infer: true })
      .replace(/\/+$/, '');
    const model = this.config.get('FALLBACK_LLM_MODEL', { infer: true });

    const response = await fetchLlmWithTimeout(
      `${baseUrl}/chat/completions`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          temperature: args.temperature ?? 0.1,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: args.system },
            { role: 'user', content: formatUntrustedInputBlock(args.input) },
          ],
        }),
      },
      'Fallback LLM',
      args.timeoutMs,
    );

    if (!response.ok) {
      const body = await response.text().catch(() => '');
      this.logger.warn(
        {
          provider: this.name,
          status: response.status,
          body: body.slice(0, 300),
        },
        'OpenAI-compatible LLM API error',
      );
      if (response.status === 429) {
        throw new AiRateLimitError(
          'AI research service is temporarily at capacity. Please try again shortly.',
          parseRetryAfterMs(response.headers.get('retry-after')),
        );
      }
      throw new AiProviderError(
        'AI research service encountered an upstream error. Please try again shortly.',
        { retryable: response.status >= 500 },
      );
    }

    const rawBody: unknown = await response.json();
    const payload = OpenAiChatResponseSchema.safeParse(rawBody);
    const rawText = payload.success
      ? payload.data.choices?.[0]?.message?.content
      : undefined;

    return {
      data: parseAndValidateLlmJson(rawText, args.schema, 'Fallback LLM'),
      modelInfo: {
        provider: this.name,
        model,
        promptVersion: args.promptVersion,
      },
    };
  }

  async *streamText(args: StreamTextArgs): AsyncGenerator<string> {
    const apiKey = this.config.get('FALLBACK_LLM_API_KEY', { infer: true });
    if (!apiKey) {
      throw new AiProviderUnavailableError(
        'FALLBACK_LLM_API_KEY is not configured',
        true,
      );
    }

    const baseUrl = this.config
      .get('FALLBACK_LLM_BASE_URL', { infer: true })
      .replace(/\/+$/, '');
    const model = this.config.get('FALLBACK_LLM_MODEL', { infer: true });

    const response = await fetchLlmWithTimeout(
      `${baseUrl}/chat/completions`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        signal: args.signal,
        body: JSON.stringify({
          model,
          stream: true,
          temperature: args.temperature ?? 0.2,
          messages: [
            { role: 'system', content: args.system },
            { role: 'user', content: formatUntrustedInputBlock(args.input) },
          ],
        }),
      },
      'Fallback LLM',
      args.timeoutMs,
    );

    if (!response.ok) {
      const body = await response.text().catch(() => '');
      this.logger.warn(
        {
          provider: this.name,
          status: response.status,
          body: body.slice(0, 300),
        },
        'OpenAI-compatible LLM stream error',
      );
      if (response.status === 429) {
        throw new AiRateLimitError(
          'AI research service is temporarily at capacity. Please try again shortly.',
          parseRetryAfterMs(response.headers.get('retry-after')),
        );
      }
      throw new AiProviderError(
        'AI research service encountered an upstream error. Please try again shortly.',
        { retryable: response.status >= 500 },
      );
    }

    yield* parseSseTextStream(
      response.body,
      extractOpenAiSseDelta,
      args.signal,
    );
  }

  async embed(_texts: string[]): Promise<number[][]> {
    throw new AiProviderUnavailableError(
      'Embeddings are only supported on the primary Gemini provider',
    );
  }
}
