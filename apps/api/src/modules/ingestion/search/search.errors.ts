import { ErrorCode } from '@buywise/dtos';
import {
  AppDomainError,
  AppErrorKind,
} from '#infra/errors/app-domain.error.js';

export class SearchRateLimitError extends AppDomainError {
  readonly retryAfterMs?: number;

  constructor(message: string, retryAfterMs?: number) {
    super(ErrorCode.RATE_LIMIT_EXCEEDED, message, {
      kind: AppErrorKind.RATE_LIMITED,
      ...(retryAfterMs !== undefined
        ? { retryAfterSeconds: Math.max(1, Math.ceil(retryAfterMs / 1000)) }
        : {}),
    });
    if (retryAfterMs !== undefined) {
      this.retryAfterMs = retryAfterMs;
    }
  }
}

export class SearchUnavailableError extends AppDomainError {
  constructor(message = 'Search provider is unavailable') {
    super(ErrorCode.INTERNAL_ERROR, message, AppErrorKind.BAD_GATEWAY);
  }
}

export class SearchAuthError extends AppDomainError {
  constructor(message = 'Search provider authentication failed') {
    super(ErrorCode.UNAUTHORIZED, message, AppErrorKind.BAD_GATEWAY);
  }
}
