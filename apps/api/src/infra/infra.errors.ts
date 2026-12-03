import { ErrorCode } from '@buywise/dtos';
import { AppDomainError, AppErrorKind } from './errors/app-domain.error.js';

export class SafeFetchBlockedError extends AppDomainError {
  constructor(message: string) {
    super(ErrorCode.FORBIDDEN, message, AppErrorKind.FORBIDDEN);
  }
}

export class SafeFetchRateLimitError extends AppDomainError {
  constructor(message: string) {
    super(ErrorCode.RATE_LIMIT_EXCEEDED, message, AppErrorKind.RATE_LIMITED);
  }
}

export class RateLimitExceededError extends AppDomainError {
  constructor(retryAfterSeconds: number) {
    super(
      ErrorCode.RATE_LIMIT_EXCEEDED,
      'Rate limit exceeded, please retry later',
      {
        kind: AppErrorKind.RATE_LIMITED,
        retryAfterSeconds,
      },
    );
  }
}
