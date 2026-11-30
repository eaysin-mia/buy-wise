import { HttpStatus, Injectable, Logger, Optional } from '@nestjs/common';
import { ErrorCode } from '@buywise/dtos/common';
import { DomainError } from '../../../infra/http/http-exception.filter.js';
import { GeminiProvider } from './gemini.provider.js';
import { type GenerateArgs, LlmHttpError } from './llm-provider.interface.js';
import { OpenAiCompatibleProvider } from './openai-compatible.provider.js';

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
    private readonly primary: GeminiProvider,
    private readonly fallback: OpenAiCompatibleProvider,
    @Optional() sleepFn?: SleepFn,
  ) {
    this.sleep = sleepFn ?? defaultSleep;
  }

  async generate<T>(args: GenerateArgs<T>): Promise<T> {
    if (this.primary.isConfigured()) {
      try {
        return await this.withRetry(() => this.primary.generate(args));
      } catch (error) {
        if (!this.shouldFallback(error) || !this.fallback.isConfigured()) {
          throw this.toDomainError(error);
        }
        this.logger.warn(
          `Primary LLM failed (${error instanceof Error ? error.message : String(error)}); falling back`,
        );
      }
    }

    if (this.fallback.isConfigured()) {
      try {
        return await this.fallback.generate(args);
      } catch (error) {
        throw this.toDomainError(error);
      }
    }

    throw new DomainError(
      ErrorCode.AI_PROVIDER_ERROR,
      'No LLM provider is configured',
      HttpStatus.SERVICE_UNAVAILABLE,
    );
  }

  async embed(texts: string[]): Promise<number[][]> {
    try {
      return await this.withRetry(() => this.primary.embed(texts));
    } catch (error) {
      throw this.toDomainError(error);
    }
  }

  private async withRetry<T>(fn: () => Promise<T>): Promise<T> {
    let lastError: unknown;
    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      try {
        return await fn();
      } catch (error) {
        lastError = error;
        const isRetryable =
          error instanceof LlmHttpError &&
          (error.statusCode === 429 || error.statusCode >= 500);
        if (!isRetryable || attempt === this.maxRetries) {
          throw error;
        }
        const delayMs = this.baseDelayMs * Math.pow(2, attempt);
        await this.sleep(delayMs);
      }
    }
    throw lastError;
  }

  private shouldFallback(error: unknown): boolean {
    if (error instanceof LlmHttpError) {
      return (
        error.statusCode === 429 ||
        error.statusCode >= 500 ||
        error.statusCode === HttpStatus.SERVICE_UNAVAILABLE
      );
    }
    return false;
  }

  private toDomainError(error: unknown): DomainError {
    if (error instanceof DomainError) return error;
    if (error instanceof LlmHttpError) {
      return new DomainError(
        ErrorCode.AI_PROVIDER_ERROR,
        error.message,
        error.statusCode === 429
          ? HttpStatus.TOO_MANY_REQUESTS
          : HttpStatus.BAD_GATEWAY,
      );
    }
    return new DomainError(
      ErrorCode.AI_PROVIDER_ERROR,
      error instanceof Error ? error.message : 'Unknown LLM failure',
      HttpStatus.BAD_GATEWAY,
    );
  }
}
