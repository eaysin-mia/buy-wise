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

const OPENROUTER_CHAT_URL = 'https://openrouter.ai/api/v1/chat/completions';

const OpenRouterChatResponseSchema = z.object({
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
export class OpenRouterProvider implements LlmPort {
  readonly name = 'openrouter';
  private readonly logger = new Logger(OpenRouterProvider.name);

  constructor(private readonly config: ConfigService<ApiEnv, true>) {}

  isConfigured(): boolean {
    return Boolean(this.config.get('OPENROUTER_API_KEY', { infer: true }));
  }

  async generate<T>(args: GenerateArgs<T>): Promise<GenerateResult<T>> {
    const apiKey = this.config.get('OPENROUTER_API_KEY', { infer: true });
    if (!apiKey) {
      throw new AiProviderUnavailableError(
        'OPENROUTER_API_KEY is not configured',
        true,
      );
    }

    const model = this.config.get('OPENROUTER_MODEL', { infer: true });
    const webOrigin = this.config.get('WEB_ORIGIN', { infer: true });
    const referer = webOrigin.split(',')[0]?.trim() || 'http://localhost:3000';

    const schemaName = args.promptVersion.replace(/[^a-zA-Z0-9_-]/g, '_');
    const jsonSchemaFormat = {
      type: 'json_schema' as const,
      json_schema: {
        name: schemaName,
        strict: false,
        schema: z.toJSONSchema(args.schema),
      },
    };

    let response = await this.postChatCompletion({
      apiKey,
      model,
      referer,
      args,
      responseFormat: jsonSchemaFormat,
    });

    if (response.status === 400) {
      response = await this.postChatCompletion({
        apiKey,
        model,
        referer,
        args,
        responseFormat: { type: 'json_object' },
      });
    }

    if (!response.ok) {
      await this.throwNormalizedError(response, model);
    }

    const rawBody: unknown = await response.json();
    const payload = OpenRouterChatResponseSchema.safeParse(rawBody);
    const rawText = payload.success
      ? payload.data.choices?.[0]?.message?.content
      : undefined;

    return {
      data: parseAndValidateLlmJson(rawText, args.schema, 'OpenRouter'),
      modelInfo: {
        provider: this.name,
        model,
        promptVersion: args.promptVersion,
      },
    };
  }

  async *streamText(args: StreamTextArgs): AsyncGenerator<string> {
    const apiKey = this.config.get('OPENROUTER_API_KEY', { infer: true });
    if (!apiKey) {
      throw new AiProviderUnavailableError(
        'OPENROUTER_API_KEY is not configured',
        true,
      );
    }

    const model = this.config.get('OPENROUTER_MODEL', { infer: true });
    const webOrigin = this.config.get('WEB_ORIGIN', { infer: true });
    const referer = webOrigin.split(',')[0]?.trim() || 'http://localhost:3000';

    const response = await fetchLlmWithTimeout(
      OPENROUTER_CHAT_URL,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
          'HTTP-Referer': referer,
          'X-Title': 'BuyWise',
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
      'OpenRouter',
      args.timeoutMs,
    );

    if (!response.ok) {
      await this.throwNormalizedError(response, model);
    }

    yield* parseSseTextStream(
      response.body,
      extractOpenAiSseDelta,
      args.signal,
    );
  }

  private async postChatCompletion<T>(params: {
    apiKey: string;
    model: string;
    referer: string;
    args: GenerateArgs<T>;
    responseFormat:
      | { type: 'json_object' }
      | {
          type: 'json_schema';
          json_schema: {
            name: string;
            strict: boolean;
            schema: Record<string, unknown>;
          };
        };
  }): Promise<Response> {
    return fetchLlmWithTimeout(
      OPENROUTER_CHAT_URL,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${params.apiKey}`,
          'HTTP-Referer': params.referer,
          'X-Title': 'BuyWise',
        },
        body: JSON.stringify({
          model: params.model,
          temperature: params.args.temperature ?? 0.1,
          response_format: params.responseFormat,
          messages: [
            { role: 'system', content: params.args.system },
            {
              role: 'user',
              content: formatUntrustedInputBlock(params.args.input),
            },
          ],
        }),
      },
      'OpenRouter',
      params.args.timeoutMs,
    );
  }

  async embed(_texts: string[]): Promise<number[][]> {
    throw new AiProviderUnavailableError(
      'Embeddings are only supported on the primary Gemini provider',
    );
  }

  private async throwNormalizedError(
    response: Response,
    model: string,
  ): Promise<never> {
    const body = await response.text().catch(() => '');
    this.logger.warn(
      {
        provider: this.name,
        status: response.status,
        model,
        body: body.slice(0, 300),
      },
      'OpenRouter API error',
    );
    if (response.status === 429) {
      throw new AiRateLimitError(
        'AI research service is temporarily at capacity. Please try again shortly.',
        parseRetryAfterMs(response.headers.get('retry-after')),
      );
    }
    if (response.status === 402) {
      throw new AiProviderError(
        'AI provider quota is temporarily unavailable.',
        { retryable: false },
      );
    }
    if (response.status === 404) {
      throw new AiProviderError(
        'Configured AI model is currently unavailable.',
        { retryable: false },
      );
    }
    throw new AiProviderError(
      'AI research service encountered an upstream error. Please try again shortly.',
      { retryable: response.status >= 500 },
    );
  }
}
