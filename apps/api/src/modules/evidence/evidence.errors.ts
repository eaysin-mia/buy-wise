import { HttpStatus } from '@nestjs/common';
import { ErrorCode } from '@buywise/dtos';
import { DomainError } from '#infra/http/http-exception.filter.js';

export class EvidenceNotFoundError extends DomainError {
  constructor(id: string) {
    super(
      ErrorCode.NOT_FOUND,
      `Evidence "${id}" was not found`,
      HttpStatus.NOT_FOUND,
    );
  }
}
