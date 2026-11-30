import { HttpStatus } from '@nestjs/common';
import { ErrorCode } from '@buywise/dtos';
import { DomainError } from '#infra/http/http-exception.filter.js';

export class AiQuotaExceededError extends DomainError {
  constructor(message: string) {
    super(ErrorCode.AI_QUOTA_EXCEEDED, message, HttpStatus.TOO_MANY_REQUESTS);
  }
}

export class AiRateLimitError extends DomainError {
  constructor(
    message: string,
    public readonly retryAfterMs?: number,
  ) {
    super(ErrorCode.AI_PROVIDER_ERROR, message, HttpStatus.TOO_MANY_REQUESTS);
  }
}

export class AiProviderError extends DomainError {
  constructor(
    message: string,
    status: HttpStatus = HttpStatus.BAD_GATEWAY,
    public readonly retryable: boolean = status >= 500 ||
      status === HttpStatus.SERVICE_UNAVAILABLE,
  ) {
    super(ErrorCode.AI_PROVIDER_ERROR, message, status);
  }
}

export class AiOutputInvalidError extends DomainError {
  constructor(message: string) {
    super(ErrorCode.AI_OUTPUT_INVALID, message, HttpStatus.BAD_GATEWAY);
  }
}

export class EmbeddingUnavailableError extends DomainError {
  constructor(message = 'Embedding provider is unavailable') {
    super(ErrorCode.AI_PROVIDER_ERROR, message, HttpStatus.SERVICE_UNAVAILABLE);
  }
}
