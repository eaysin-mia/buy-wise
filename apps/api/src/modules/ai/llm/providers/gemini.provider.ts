import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { z } from 'zod';
import type { ApiEnv } from '#infra/env.js';
import { parseRetryAfterMs } from '#infra/http/parse-retry-after.js';
import {
  AiOutputInvalidError,
  AiProviderError,
  AiProviderUnavailableError,
  AiRateLimitError,
} from '#modules/ai/domain/ai.errors.js';
import {
  fetchLlmWithTimeout,
  formatUntrustedInputBlock,
  parseAndValidateLlmJson,
  parseSseTextStream,
  toGeminiResponseSchema,
} from '../llm.helpers.js';
import type {
  GenerateArgs,
  GenerateResult,
  LlmPort,
  StreamTextArgs,
} from '../llm.port.js';

const GEMINI_GENERATE_MODEL = 'gemini-3.5-flash-lite';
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
  private readonly logger = new Logger(GeminiProvider.name);

  constructor(private readonly config: ConfigService<ApiEnv, true>) {}

  isConfigured(): boolean {
    return Boolean(this.config.get('GEMINI_API_KEY', { infer: true }));
  }

  async generate<T>(args: GenerateArgs<T>): Promise<GenerateResult<T>> {
    const apiKey = this.config.get('GEMINI_API_KEY', { infer: true });
    if (!apiKey) {
      throw new AiProviderUnavailableError(
        'GEMINI_API_KEY is not configured',
        true,
      );
    }

    const url = `${GEMINI_BASE_URL}/models/${GEMINI_GENERATE_MODEL}:generateContent`;
    const postGenerate = (includeSchema: boolean) =>
      fetchLlmWithTimeout(
        url,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-goog-api-key': apiKey,
          },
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
              ...(includeSchema
                ? { responseSchema: toGeminiResponseSchema(args.schema) }
                : {}),
            },
          }),
        },
        'Gemini',
        args.timeoutMs,
      );

    let response = await postGenerate(true);
    if (response.status === 400) {
      response = await postGenerate(false);
    }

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

  async *streamText(args: StreamTextArgs): AsyncGenerator<string> {
    const apiKey = this.config.get('GEMINI_API_KEY', { infer: true });
    if (!apiKey) {
      throw new AiProviderUnavailableError(
        'GEMINI_API_KEY is not configured',
        true,
      );
    }

    const url = `${GEMINI_BASE_URL}/models/${GEMINI_GENERATE_MODEL}:streamGenerateContent?alt=sse`;
    const response = await fetchLlmWithTimeout(
      url,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-goog-api-key': apiKey,
        },
        signal: args.signal,
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: args.system }] },
          contents: [
            {
              role: 'user',
              parts: [{ text: formatUntrustedInputBlock(args.input) }],
            },
          ],
          generationConfig: {
            temperature: args.temperature ?? 0.2,
          },
        }),
      },
      'Gemini',
      args.timeoutMs,
    );

    if (!response.ok) {
      await this.throwNormalizedError(response, 'Gemini stream error');
    }

    yield* parseSseTextStream(
      response.body,
      (parsed) => {
        const res = GeminiGenerateResponseSchema.safeParse(parsed);
        const text = res.success
          ? res.data.candidates?.[0]?.content?.parts?.[0]?.text
          : undefined;
        return typeof text === 'string' && text.length > 0 ? text : undefined;
      },
      args.signal,
    );
  }

  async embed(texts: string[]): Promise<number[][]> {
    if (texts.length === 0) return [];

    const apiKey = this.config.get('GEMINI_API_KEY', { infer: true });
    if (!apiKey) {
      throw new AiProviderUnavailableError(
        'GEMINI_API_KEY is not configured for embeddings',
        true,
      );
    }

    const url = `${GEMINI_BASE_URL}/models/${GEMINI_EMBED_MODEL}:batchEmbedContents`;
    const response = await fetchLlmWithTimeout(
      url,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          requests: texts.map((text) => ({
            model: `models/${GEMINI_EMBED_MODEL}`,
            content: { parts: [{ text }] },
          })),
        }),
      },
      'Gemini',
    );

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
    this.logger.warn(
      {
        provider: this.name,
        prefix,
        status: response.status,
        body: body.slice(0, 300),
      },
      'Gemini API error',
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
}
