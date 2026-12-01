import { ErrorCode } from '@buywise/dtos';
import {
  AppDomainError,
  AppErrorKind,
} from '#infra/errors/app-domain.error.js';

export class SellerSlugConflictError extends AppDomainError {
  constructor(slug: string) {
    super(
      ErrorCode.CONFLICT,
      `Seller with slug "${slug}" already exists`,
      AppErrorKind.CONFLICT,
    );
  }
}

export class ListingNotFoundError extends AppDomainError {
  constructor(id: string) {
    super(
      ErrorCode.NOT_FOUND,
      `Listing "${id}" was not found`,
      AppErrorKind.NOT_FOUND,
    );
  }
}

export class UnsafeOutboundUrlError extends AppDomainError {
  constructor() {
    super(
      ErrorCode.VALIDATION_ERROR,
      'Outbound URL must use http or https protocol',
      AppErrorKind.UNPROCESSABLE,
    );
  }
}
