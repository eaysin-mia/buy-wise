import { HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { z } from 'zod';
import type { ApiEnv } from '../../../infra/env.js';
import { AiOutputInvalidError } from '../ai.errors.js';
import {
  formatUntrustedInputBlock,
  type GenerateArgs,
  type GenerateResult,
  LlmHttpError,
  type LlmProvider,
} from './llm-provider.interface.js';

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
export class GeminiProvider implements LlmProvider {
  readonly name = 'gemini';

  constructor(private readonly config: ConfigService<ApiEnv, true>) {}

  isConfigured(): boolean {
    return Boolean(this.config.get('GEMINI_API_KEY', { infer: true }));
  }

  async generate<T>(args: GenerateArgs<T>): Promise<GenerateResult<T>> {
    const apiKey = this.config.get('GEMINI_API_KEY', { infer: true });
    if (!apiKey) {
      throw new LlmHttpError(
        HttpStatus.SERVICE_UNAVAILABLE,
        this.name,
        'GEMINI_API_KEY is not configured',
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
      const body = await response.text().catch(() => '');
      throw new LlmHttpError(
        response.status,
        this.name,
        `Gemini API error (${response.status}): ${body.slice(0, 200)}`,
      );
    }

    const rawBody: unknown = await response.json();
    const payload = GeminiGenerateResponseSchema.safeParse(rawBody);
    const rawText = payload.success
      ? payload.data.candidates?.[0]?.content?.parts?.[0]?.text
      : undefined;
    if (!rawText) {
      throw new AiOutputInvalidError('Gemini returned empty response');
    }

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(rawText);
    } catch {
      throw new AiOutputInvalidError('Gemini returned invalid JSON');
    }

    const validated = args.schema.safeParse(parsedJson);
    if (!validated.success) {
      throw new AiOutputInvalidError(
        `Gemini output failed schema validation: ${validated.error.message}`,
      );
    }

    return {
      data: validated.data,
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
      throw new LlmHttpError(
        HttpStatus.SERVICE_UNAVAILABLE,
        this.name,
        'GEMINI_API_KEY is not configured for embeddings',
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
      const body = await response.text().catch(() => '');
      throw new LlmHttpError(
        response.status,
        this.name,
        `Gemini embed error (${response.status}): ${body.slice(0, 200)}`,
      );
    }

    const rawBody: unknown = await response.json();
    const payload = GeminiBatchEmbedResponseSchema.safeParse(rawBody);
    if (!payload.success) {
      throw new AiOutputInvalidError('Gemini embed returned invalid response');
    }

    return (payload.data.embeddings ?? []).map((item) => item.values ?? []);
  }
}
