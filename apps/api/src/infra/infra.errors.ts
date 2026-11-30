import { HttpStatus } from '@nestjs/common';
import { ErrorCode } from '@buywise/dtos';
import { DomainError } from './http/http-exception.filter.js';

export class SafeFetchBlockedError extends DomainError {
  constructor(message: string) {
    super(ErrorCode.FORBIDDEN, message, HttpStatus.FORBIDDEN);
  }
}
