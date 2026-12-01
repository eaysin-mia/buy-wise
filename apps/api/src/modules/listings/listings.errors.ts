import { HttpStatus } from '@nestjs/common';
import { ErrorCode } from '@buywise/dtos';
import { DomainError } from '#infra/http/http-exception.filter.js';

export class SellerSlugConflictError extends DomainError {
  constructor(slug: string) {
    super(
      ErrorCode.CONFLICT,
      `Seller with slug "${slug}" already exists`,
      HttpStatus.CONFLICT,
    );
  }
}

export class ListingNotFoundError extends DomainError {
  constructor(id: string) {
    super(
      ErrorCode.NOT_FOUND,
      `Listing "${id}" was not found`,
      HttpStatus.NOT_FOUND,
    );
  }
}

export class UnsafeOutboundUrlError extends DomainError {
  constructor() {
    super(
      ErrorCode.VALIDATION_ERROR,
      'Outbound URL must use http or https protocol',
      HttpStatus.UNPROCESSABLE_ENTITY,
    );
  }
}
