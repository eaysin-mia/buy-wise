import { HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ErrorCode } from '@buywise/dtos/common';
import type { ApiEnv } from '../../../infra/env.js';
import { DomainError } from '../../../infra/http/http-exception.filter.js';
import {
  formatUntrustedInputBlock,
  type GenerateArgs,
  LlmHttpError,
  type LlmProvider,
} from './llm-provider.interface.js';

const GEMINI_GENERATE_MODEL = 'gemini-2.5-flash';
const GEMINI_EMBED_MODEL = 'text-embedding-004';
const GEMINI_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta';

interface GeminiGenerateResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{ text?: string }>;
    };
  }>;
}

interface GeminiBatchEmbedResponse {
  embeddings?: Array<{ values?: number[] }>;
}

@Injectable()
export class GeminiProvider implements LlmProvider {
  readonly name = 'gemini';

  constructor(private readonly config: ConfigService<ApiEnv, true>) {}

  isConfigured(): boolean {
    return Boolean(this.config.get('GEMINI_API_KEY', { infer: true }));
  }

  async generate<T>(args: GenerateArgs<T>): Promise<T> {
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

    const payload = (await response.json()) as GeminiGenerateResponse;
    const rawText = payload.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) {
      throw new DomainError(
        ErrorCode.AI_OUTPUT_INVALID,
        'Gemini returned empty response',
        HttpStatus.BAD_GATEWAY,
      );
    }

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(rawText);
    } catch {
      throw new DomainError(
        ErrorCode.AI_OUTPUT_INVALID,
        'Gemini returned invalid JSON',
        HttpStatus.BAD_GATEWAY,
      );
    }

    const validated = args.schema.safeParse(parsedJson);
    if (!validated.success) {
      throw new DomainError(
        ErrorCode.AI_OUTPUT_INVALID,
        `Gemini output failed schema validation: ${validated.error.message}`,
        HttpStatus.BAD_GATEWAY,
      );
    }

    return validated.data;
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

    const payload = (await response.json()) as GeminiBatchEmbedResponse;
    return (payload.embeddings ?? []).map((item) => item.values ?? []);
  }
}
