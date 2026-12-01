import { ErrorCode } from '@buywise/dtos';
import {
  AppDomainError,
  AppErrorKind,
} from '#infra/errors/app-domain.error.js';

export class AiQuotaExceededError extends AppDomainError {
  constructor(message: string) {
    super(ErrorCode.AI_QUOTA_EXCEEDED, message, AppErrorKind.RATE_LIMITED);
  }
}

export class AiRateLimitError extends AppDomainError {
  readonly retryAfterMs?: number;

  constructor(message: string, retryAfterMs?: number) {
    super(ErrorCode.AI_PROVIDER_ERROR, message, {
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

export class AiProviderError extends AppDomainError {
  readonly retryable: boolean;

  constructor(
    message: string,
    options?: {
      readonly kind?: AppErrorKind;
      readonly retryable?: boolean;
    },
  ) {
    const kind = options?.kind ?? AppErrorKind.BAD_GATEWAY;
    super(ErrorCode.AI_PROVIDER_ERROR, message, kind);
    this.retryable =
      options?.retryable ??
      (kind === AppErrorKind.BAD_GATEWAY ||
        kind === AppErrorKind.SERVICE_UNAVAILABLE);
  }
}

export class AiProviderUnavailableError extends AiProviderError {
  constructor(message: string, retryable = false) {
    super(message, {
      kind: AppErrorKind.SERVICE_UNAVAILABLE,
      retryable,
    });
  }
}

export class AiOutputInvalidError extends AppDomainError {
  constructor(message: string) {
    super(ErrorCode.AI_OUTPUT_INVALID, message, AppErrorKind.BAD_GATEWAY);
  }
}

export class EmbeddingUnavailableError extends AppDomainError {
  constructor(message = 'Embedding provider is unavailable') {
    super(
      ErrorCode.AI_PROVIDER_ERROR,
      message,
      AppErrorKind.SERVICE_UNAVAILABLE,
    );
  }
}
