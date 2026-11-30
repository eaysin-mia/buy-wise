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
export class OpenAiCompatibleProvider implements LlmProvider {
  readonly name = 'openai-compatible-fallback';

  constructor(private readonly config: ConfigService<ApiEnv, true>) {}

  isConfigured(): boolean {
    return Boolean(this.config.get('FALLBACK_LLM_API_KEY', { infer: true }));
  }

  async generate<T>(args: GenerateArgs<T>): Promise<GenerateResult<T>> {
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

    const rawBody: unknown = await response.json();
    const payload = OpenAiChatResponseSchema.safeParse(rawBody);
    const rawText = payload.success
      ? payload.data.choices?.[0]?.message?.content
      : undefined;
    if (!rawText) {
      throw new AiOutputInvalidError('Fallback LLM returned empty response');
    }

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(rawText);
    } catch {
      throw new AiOutputInvalidError('Fallback LLM returned invalid JSON');
    }

    const validated = args.schema.safeParse(parsedJson);
    if (!validated.success) {
      throw new AiOutputInvalidError(
        `Fallback LLM output failed schema validation: ${validated.error.message}`,
      );
    }

    return {
      data: validated.data,
      modelInfo: {
        provider: this.name,
        model,
        promptVersion: args.promptVersion,
      },
    };
  }

  async embed(): Promise<number[][]> {
    throw new LlmHttpError(
      HttpStatus.NOT_IMPLEMENTED,
      this.name,
      'Embeddings are only supported on the primary Gemini provider',
    );
  }
}
