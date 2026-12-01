import { HttpStatus } from '@nestjs/common';
import { ErrorCode } from '@buywise/dtos';
import { DomainError } from './http/http-exception.filter.js';

export class SafeFetchBlockedError extends DomainError {
  constructor(message: string) {
    super(ErrorCode.FORBIDDEN, message, HttpStatus.FORBIDDEN);
  }
}

export class SafeFetchRateLimitError extends DomainError {
  constructor(message: string) {
    super(ErrorCode.RATE_LIMIT_EXCEEDED, message, HttpStatus.TOO_MANY_REQUESTS);
  }
}

export class RateLimitExceededError extends DomainError {
  constructor(readonly retryAfterSeconds: number) {
    super(
      ErrorCode.RATE_LIMIT_EXCEEDED,
      'Rate limit exceeded, please retry later',
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }
}
