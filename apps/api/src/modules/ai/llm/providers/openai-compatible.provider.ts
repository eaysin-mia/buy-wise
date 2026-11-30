import { HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { z } from 'zod';
import type { ApiEnv } from '#infra/env.js';
import { parseRetryAfterMs } from '#infra/http/parse-retry-after.js';
import { AiProviderError, AiRateLimitError } from '#modules/ai/ai.errors.js';
import {
  formatUntrustedInputBlock,
  parseAndValidateLlmJson,
} from '../llm.helpers.js';
import type { GenerateArgs, GenerateResult, LlmPort } from '../llm.port.js';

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

  constructor(private readonly config: ConfigService<ApiEnv, true>) {}

  isConfigured(): boolean {
    return Boolean(this.config.get('FALLBACK_LLM_API_KEY', { infer: true }));
  }

  async generate<T>(args: GenerateArgs<T>): Promise<GenerateResult<T>> {
    const apiKey = this.config.get('FALLBACK_LLM_API_KEY', { infer: true });
    if (!apiKey) {
      throw new AiProviderError(
        'FALLBACK_LLM_API_KEY is not configured',
        HttpStatus.SERVICE_UNAVAILABLE,
        true,
      );
    }

    const baseUrl = this.config
      .get('FALLBACK_LLM_BASE_URL', { infer: true })
      .replace(/\/+$/, '');
    const model = this.config.get('FALLBACK_LLM_MODEL', { infer: true });

    const response = await fetch(`${baseUrl}/chat/completions`, {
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
    });

    if (!response.ok) {
      const body = await response.text().catch(() => '');
      const message = `Fallback LLM error (${response.status}): ${body.slice(0, 200)}`;
      if (response.status === 429) {
        throw new AiRateLimitError(
          message,
          parseRetryAfterMs(response.headers.get('retry-after')),
        );
      }
      throw new AiProviderError(
        message,
        HttpStatus.BAD_GATEWAY,
        response.status >= 500,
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

  async embed(_texts: string[]): Promise<number[][]> {
    throw new AiProviderError(
      'Embeddings are only supported on the primary Gemini provider',
      HttpStatus.NOT_IMPLEMENTED,
      false,
    );
  }
}
