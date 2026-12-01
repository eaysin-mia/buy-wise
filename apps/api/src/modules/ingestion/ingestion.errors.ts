import { HttpStatus } from '@nestjs/common';
import { ErrorCode } from '@buywise/dtos';
import { DomainError } from '#infra/http/http-exception.filter.js';

export class SourceKeyConflictError extends DomainError {
  constructor(key: string) {
    super(
      ErrorCode.CONFLICT,
      `Source with key "${key}" already exists`,
      HttpStatus.CONFLICT,
    );
  }
}

export class SourceNotFoundError extends DomainError {
  constructor(idOrKey: string) {
    super(
      ErrorCode.NOT_FOUND,
      `Source "${idOrKey}" was not found`,
      HttpStatus.NOT_FOUND,
    );
  }
}
