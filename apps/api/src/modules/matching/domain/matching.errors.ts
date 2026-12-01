import { ErrorCode } from '@buywise/dtos';
import {
  AppDomainError,
  AppErrorKind,
} from '#infra/errors/app-domain.error.js';

export class InvalidIngestionUrlError extends AppDomainError {
  constructor(url: string) {
    super(
      ErrorCode.VALIDATION_ERROR,
      `Invalid URL: ${url}`,
      AppErrorKind.UNPROCESSABLE,
    );
  }
}

export class UnsupportedSourceDomainError extends AppDomainError {
  constructor(hostname: string) {
    super(
      ErrorCode.VALIDATION_ERROR,
      `Unsupported source domain "${hostname}"; please search by product name instead`,
      AppErrorKind.UNPROCESSABLE,
    );
  }
}

export class UpstreamPageFetchError extends AppDomainError {
  constructor(status: number) {
    super(
      ErrorCode.NOT_FOUND,
      `Upstream page returned HTTP ${status}`,
      AppErrorKind.BAD_GATEWAY,
    );
  }
}
