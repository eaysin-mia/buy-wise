import { ErrorCode } from '@buywise/dtos';
import {
  AppDomainError,
  AppErrorKind,
} from '#infra/errors/app-domain.error.js';

export class SourceKeyConflictError extends AppDomainError {
  constructor(key: string) {
    super(
      ErrorCode.CONFLICT,
      `Source with key "${key}" already exists`,
      AppErrorKind.CONFLICT,
    );
  }
}

export class SourceNotFoundError extends AppDomainError {
  constructor(idOrKey: string) {
    super(
      ErrorCode.NOT_FOUND,
      `Source "${idOrKey}" was not found`,
      AppErrorKind.NOT_FOUND,
    );
  }
}

export class InvalidSourceOperationError extends AppDomainError {
  constructor(message: string) {
    super(ErrorCode.VALIDATION_ERROR, message, AppErrorKind.UNPROCESSABLE);
  }
}
