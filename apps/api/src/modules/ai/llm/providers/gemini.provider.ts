import { HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { z } from 'zod';
import type { ApiEnv } from '#infra/env.js';
import { parseRetryAfterMs } from '#infra/http/parse-retry-after.js';
import {
  AiOutputInvalidError,
  AiProviderError,
  AiRateLimitError,
} from '#modules/ai/ai.errors.js';
import {
  formatUntrustedInputBlock,
  parseAndValidateLlmJson,
} from '../llm.helpers.js';
import type { GenerateArgs, GenerateResult, LlmPort } from '../llm.port.js';

const GEMINI_GENERATE_MODEL = 'gemini-2.5-flash';
const GEMINI_EMBED_MODEL = 'text-embedding-004';
const GEMINI_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta';

const GeminiGenerateResponseSchema = z.object({
  candidates: z
    .array(
      z.object({
        content: z
          .object({
            parts: z
              .array(z.object({ text: z.string().optional() }))
              .optional(),
          })
          .optional(),
      }),
    )
    .optional(),
});

const GeminiBatchEmbedResponseSchema = z.object({
  embeddings: z
    .array(z.object({ values: z.array(z.number()).optional() }))
    .optional(),
});

@Injectable()
export class GeminiProvider implements LlmPort {
  readonly name = 'gemini';

  constructor(private readonly config: ConfigService<ApiEnv, true>) {}

  isConfigured(): boolean {
    return Boolean(this.config.get('GEMINI_API_KEY', { infer: true }));
  }

  async generate<T>(args: GenerateArgs<T>): Promise<GenerateResult<T>> {
    const apiKey = this.config.get('GEMINI_API_KEY', { infer: true });
    if (!apiKey) {
      throw new AiProviderError(
        'GEMINI_API_KEY is not configured',
        HttpStatus.SERVICE_UNAVAILABLE,
        true,
      );
    }

    const url = `${GEMINI_BASE_URL}/models/${GEMINI_GENERATE_MODEL}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: args.system }] },
        contents: [
          {
            role: 'user',
            parts: [{ text: formatUntrustedInputBlock(args.input) }],
          },
        ],
        generationConfig: {
          temperature: args.temperature ?? 0.1,
          responseMimeType: 'application/json',
        },
      }),
    });

    if (!response.ok) {
      await this.throwNormalizedError(response, 'Gemini API error');
    }

    const rawBody: unknown = await response.json();
    const payload = GeminiGenerateResponseSchema.safeParse(rawBody);
    const rawText = payload.success
      ? payload.data.candidates?.[0]?.content?.parts?.[0]?.text
      : undefined;

    return {
      data: parseAndValidateLlmJson(rawText, args.schema, 'Gemini'),
      modelInfo: {
        provider: this.name,
        model: GEMINI_GENERATE_MODEL,
        promptVersion: args.promptVersion,
      },
    };
  }

  async embed(texts: string[]): Promise<number[][]> {
    if (texts.length === 0) return [];

    const apiKey = this.config.get('GEMINI_API_KEY', { infer: true });
    if (!apiKey) {
      throw new AiProviderError(
        'GEMINI_API_KEY is not configured for embeddings',
        HttpStatus.SERVICE_UNAVAILABLE,
        true,
      );
    }

    const url = `${GEMINI_BASE_URL}/models/${GEMINI_EMBED_MODEL}:batchEmbedContents?key=${encodeURIComponent(apiKey)}`;
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        requests: texts.map((text) => ({
          model: `models/${GEMINI_EMBED_MODEL}`,
          content: { parts: [{ text }] },
        })),
      }),
    });

    if (!response.ok) {
      await this.throwNormalizedError(response, 'Gemini embed error');
    }

    const rawBody: unknown = await response.json();
    const payload = GeminiBatchEmbedResponseSchema.safeParse(rawBody);
    if (!payload.success) {
      throw new AiOutputInvalidError('Gemini embed returned invalid response');
    }

    return (payload.data.embeddings ?? []).map((item) => item.values ?? []);
  }

  private async throwNormalizedError(
    response: Response,
    prefix: string,
  ): Promise<never> {
    const body = await response.text().catch(() => '');
    const message = `${prefix} (${response.status}): ${body.slice(0, 200)}`;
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
}
