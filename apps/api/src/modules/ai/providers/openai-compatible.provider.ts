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

interface OpenAiChatResponse {
  choices?: Array<{
    message?: { content?: string | null };
  }>;
}

@Injectable()
export class OpenAiCompatibleProvider implements LlmProvider {
  readonly name = 'openai-compatible-fallback';

  constructor(private readonly config: ConfigService<ApiEnv, true>) {}

  isConfigured(): boolean {
    return Boolean(this.config.get('FALLBACK_LLM_API_KEY', { infer: true }));
  }

  async generate<T>(args: GenerateArgs<T>): Promise<T> {
    const apiKey = this.config.get('FALLBACK_LLM_API_KEY', { infer: true });
    if (!apiKey) {
      throw new LlmHttpError(
        HttpStatus.SERVICE_UNAVAILABLE,
        this.name,
        'FALLBACK_LLM_API_KEY is not configured',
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
      throw new LlmHttpError(
        response.status,
        this.name,
        `Fallback LLM error (${response.status}): ${body.slice(0, 200)}`,
      );
    }

    const payload = (await response.json()) as OpenAiChatResponse;
    const rawText = payload.choices?.[0]?.message?.content;
    if (!rawText) {
      throw new DomainError(
        ErrorCode.AI_OUTPUT_INVALID,
        'Fallback LLM returned empty response',
        HttpStatus.BAD_GATEWAY,
      );
    }

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(rawText);
    } catch {
      throw new DomainError(
        ErrorCode.AI_OUTPUT_INVALID,
        'Fallback LLM returned invalid JSON',
        HttpStatus.BAD_GATEWAY,
      );
    }

    const validated = args.schema.safeParse(parsedJson);
    if (!validated.success) {
      throw new DomainError(
        ErrorCode.AI_OUTPUT_INVALID,
        `Fallback LLM output failed schema validation: ${validated.error.message}`,
        HttpStatus.BAD_GATEWAY,
      );
    }

    return validated.data;
  }

  async embed(): Promise<number[][]> {
    throw new LlmHttpError(
      HttpStatus.NOT_IMPLEMENTED,
      this.name,
      'Embeddings are only supported on the primary Gemini provider',
    );
  }
}
