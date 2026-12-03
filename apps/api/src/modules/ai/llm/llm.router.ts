import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import {
  AiOutputInvalidError,
  AiProviderError,
  AiProviderUnavailableError,
  AiRateLimitError,
  EmbeddingUnavailableError,
} from '../domain/ai.errors.js';
import {
  type GenerateArgs,
  type GenerateResult,
  LLM_FALLBACK_PORT,
  LLM_PRIMARY_PORT,
  type LlmPort,
  type StreamTextArgs,
} from './llm.port.js';

export type SleepFn = (ms: number) => Promise<void>;

const defaultSleep: SleepFn = (ms) =>
  new Promise((resolve) => setTimeout(resolve, ms));

@Injectable()
export class LlmRouterService {
  private readonly logger = new Logger(LlmRouterService.name);
  private readonly maxRetries = 3;
  private readonly baseDelayMs = 500;
  private readonly sleep: SleepFn;

  constructor(
    @Inject(LLM_PRIMARY_PORT) private readonly primary: LlmPort,
    @Inject(LLM_FALLBACK_PORT) private readonly fallback: LlmPort,
    @Optional() sleepFn?: SleepFn,
  ) {
    this.sleep = sleepFn ?? defaultSleep;
  }

  async generate<T>(args: GenerateArgs<T>): Promise<GenerateResult<T>> {
    if (this.primary.isConfigured()) {
      const startedAt = Date.now();
      try {
        return await this.withRetry(() => this.primary.generate(args));
      } catch (error) {
        if (!this.shouldFallback(error) || !this.fallback.isConfigured()) {
          throw error;
        }
        this.logger.warn({
          event: 'llm_primary_bypass',
          provider: this.primary.name,
          reason: error instanceof Error ? error.message : String(error),
          latencyMs: Date.now() - startedAt,
          fallbackUsed: true,
        });
      }
    } else if (this.fallback.isConfigured()) {
      this.logger.warn({
        event: 'llm_primary_bypass',
        provider: this.primary.name,
        reason: 'Primary provider not configured',
        latencyMs: 0,
        fallbackUsed: true,
      });
    }

    if (this.fallback.isConfigured()) {
      return this.withRetry(() => this.fallback.generate(args));
    }

    throw new AiProviderUnavailableError('No LLM provider is configured');
  }

  async *streamText(args: StreamTextArgs): AsyncGenerator<string> {
    if (this.primary.isConfigured() && this.primary.streamText) {
      const startedAt = Date.now();
      let emittedChunk = false;
      try {
        for await (const delta of this.primary.streamText(args)) {
          emittedChunk = true;
          yield delta;
        }
        return;
      } catch (error) {
        if (
          emittedChunk ||
          !this.shouldFallback(error) ||
          !this.fallback.isConfigured() ||
          !this.fallback.streamText
        ) {
          throw error;
        }
        this.logger.warn({
          event: 'llm_primary_bypass',
          provider: this.primary.name,
          reason: error instanceof Error ? error.message : String(error),
          latencyMs: Date.now() - startedAt,
          fallbackUsed: true,
        });
      }
    } else if (this.fallback.isConfigured() && this.fallback.streamText) {
      this.logger.warn({
        event: 'llm_primary_bypass',
        provider: this.primary.name,
        reason: 'Primary provider not configured for streaming',
        latencyMs: 0,
        fallbackUsed: true,
      });
    }

    if (this.fallback.isConfigured() && this.fallback.streamText) {
      yield* this.fallback.streamText(args);
      return;
    }

    throw new AiProviderUnavailableError(
      'No streaming LLM provider is configured',
    );
  }

  async embed(texts: string[]): Promise<number[][]> {
    if (!this.primary.isConfigured()) {
      throw new EmbeddingUnavailableError(
        `Primary embedding provider (${this.primary.name}) is not configured`,
      );
    }

    try {
      return await this.withRetry(() => this.primary.embed(texts));
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      throw new EmbeddingUnavailableError(
        `Primary embedding provider (${this.primary.name}) failed: ${detail}`,
      );
    }
  }

  private async withRetry<T>(fn: () => Promise<T>): Promise<T> {
    let lastError: unknown;
    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      try {
        return await fn();
      } catch (error) {
        lastError = error;
        const retryable = this.isRetryable(error);
        if (!retryable || attempt === this.maxRetries) {
          throw error;
        }
        const retryAfterMs =
          error instanceof AiRateLimitError ? error.retryAfterMs : undefined;
        const delayMs = retryAfterMs ?? this.baseDelayMs * Math.pow(2, attempt);
        await this.sleep(delayMs);
      }
    }
    throw lastError;
  }

  private isRetryable(error: unknown): boolean {
    if (error instanceof AiRateLimitError) return true;
    if (error instanceof AiOutputInvalidError) return true;
    if (error instanceof AiProviderError) return error.retryable;
    return false;
  }

  private shouldFallback(error: unknown): boolean {
    return this.isRetryable(error) || error instanceof AiProviderError;
  }
}
