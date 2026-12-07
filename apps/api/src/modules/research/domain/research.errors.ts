import { ErrorCode } from '@buywise/dtos';
import {
  AppDomainError,
  AppErrorKind,
} from '#infra/errors/app-domain.error.js';

export class ResearchSessionNotFoundError extends AppDomainError {
  constructor(id: string) {
    super(
      ErrorCode.NOT_FOUND,
      `Research session "${id}" not found`,
      AppErrorKind.NOT_FOUND,
    );
  }
}

export class ResearchReportNotFoundError extends AppDomainError {
  constructor(identifier: string) {
    super(
      ErrorCode.NOT_FOUND,
      `Research report for "${identifier}" not found`,
      AppErrorKind.NOT_FOUND,
    );
  }
}

export class ResearchOwnershipError extends AppDomainError {
  constructor() {
    super(
      ErrorCode.FORBIDDEN,
      'You do not have access to this research session',
      AppErrorKind.FORBIDDEN,
    );
  }
}

export class ResearchStateConflictError extends AppDomainError {
  constructor(message: string) {
    super(ErrorCode.CONFLICT, message, AppErrorKind.CONFLICT);
  }
}

export class ResearchValidationError extends AppDomainError {
  constructor(message: string) {
    super(ErrorCode.VALIDATION_ERROR, message, AppErrorKind.BAD_REQUEST);
  }
}

export class ResearchUnauthorizedError extends AppDomainError {
  constructor(message = 'Session authentication is required') {
    super(ErrorCode.UNAUTHORIZED, message, AppErrorKind.UNAUTHORIZED);
  }
}

export class ResearchAccountRequiredError extends AppDomainError {
  constructor(
    message = 'Sign in to a registered account to complete this action',
  ) {
    super(ErrorCode.FORBIDDEN, message, AppErrorKind.FORBIDDEN);
  }
}
