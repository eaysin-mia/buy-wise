import { HttpStatus } from '@nestjs/common';
import { ErrorCode } from '@buywise/dtos';
import { DomainError } from '#infra/http/http-exception.filter.js';

export class SearchRateLimitError extends DomainError {
  constructor(
    message: string,
    public readonly retryAfterMs?: number,
  ) {
    super(ErrorCode.RATE_LIMIT_EXCEEDED, message, HttpStatus.TOO_MANY_REQUESTS);
  }
}

export class SearchUnavailableError extends DomainError {
  constructor(message = 'Search provider is unavailable') {
    super(ErrorCode.INTERNAL_ERROR, message, HttpStatus.BAD_GATEWAY);
  }
}

export class SearchAuthError extends DomainError {
  constructor(message = 'Search provider authentication failed') {
    super(ErrorCode.UNAUTHORIZED, message, HttpStatus.BAD_GATEWAY);
  }
}
