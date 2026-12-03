import { ErrorCode } from '@buywise/dtos';

export const AppErrorKind = {
  BAD_REQUEST: 'BAD_REQUEST',
  UNAUTHORIZED: 'UNAUTHORIZED',
  FORBIDDEN: 'FORBIDDEN',
  NOT_FOUND: 'NOT_FOUND',
  CONFLICT: 'CONFLICT',
  UNPROCESSABLE: 'UNPROCESSABLE',
  RATE_LIMITED: 'RATE_LIMITED',
  BAD_GATEWAY: 'BAD_GATEWAY',
  SERVICE_UNAVAILABLE: 'SERVICE_UNAVAILABLE',
  INTERNAL: 'INTERNAL',
} as const;

export type AppErrorKind = (typeof AppErrorKind)[keyof typeof AppErrorKind];

export interface AppDomainErrorOptions {
  readonly kind?: AppErrorKind;
  readonly retryAfterSeconds?: number;
  readonly cause?: unknown;
}

const DEFAULT_KIND_BY_CODE: Readonly<Record<ErrorCode, AppErrorKind>> = {
  [ErrorCode.VALIDATION_ERROR]: AppErrorKind.BAD_REQUEST,
  [ErrorCode.UNAUTHORIZED]: AppErrorKind.UNAUTHORIZED,
  [ErrorCode.FORBIDDEN]: AppErrorKind.FORBIDDEN,
  [ErrorCode.NOT_FOUND]: AppErrorKind.NOT_FOUND,
  [ErrorCode.CONFLICT]: AppErrorKind.CONFLICT,
  [ErrorCode.RATE_LIMIT_EXCEEDED]: AppErrorKind.RATE_LIMITED,
  [ErrorCode.AI_QUOTA_EXCEEDED]: AppErrorKind.RATE_LIMITED,
  [ErrorCode.AI_PROVIDER_ERROR]: AppErrorKind.BAD_GATEWAY,
  [ErrorCode.AI_OUTPUT_INVALID]: AppErrorKind.UNPROCESSABLE,
  [ErrorCode.INTERNAL_ERROR]: AppErrorKind.INTERNAL,
};

/**
 * Framework-agnostic domain error carried from pure domain/application code
 * and translated to HTTP status codes by `HttpExceptionFilter`.
 */
export class AppDomainError extends Error {
  readonly code: ErrorCode;
  readonly kind: AppErrorKind;
  readonly retryAfterSeconds?: number;

  constructor(
    code: ErrorCode,
    message: string,
    kindOrOptions?: AppErrorKind | AppDomainErrorOptions,
  ) {
    const options: AppDomainErrorOptions =
      typeof kindOrOptions === 'string'
        ? { kind: kindOrOptions }
        : (kindOrOptions ?? {});
    super(
      message,
      options.cause !== undefined ? { cause: options.cause } : undefined,
    );
    this.name = new.target.name;
    this.code = code;
    this.kind = options.kind ?? DEFAULT_KIND_BY_CODE[code];
    if (options.retryAfterSeconds !== undefined) {
      this.retryAfterSeconds = options.retryAfterSeconds;
    }
  }
}
