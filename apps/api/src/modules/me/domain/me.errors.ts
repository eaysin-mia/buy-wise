import { ErrorCode } from '@buywise/dtos';
import {
  AppDomainError,
  AppErrorKind,
} from '#infra/errors/app-domain.error.js';

export class AccountRequiredError extends AppDomainError {
  constructor(message = 'A verified account is required for this action') {
    super(ErrorCode.FORBIDDEN, message, AppErrorKind.FORBIDDEN);
  }
}

export class SavedProductNotFoundError extends AppDomainError {
  constructor(id: string) {
    super(
      ErrorCode.NOT_FOUND,
      `Saved product ${id} not found`,
      AppErrorKind.NOT_FOUND,
    );
  }
}

export class SavedProductVariantNotFoundError extends AppDomainError {
  constructor(variantId: string) {
    super(
      ErrorCode.NOT_FOUND,
      `Product variant ${variantId} not found`,
      AppErrorKind.NOT_FOUND,
    );
  }
}

export class SavedProductCapReachedError extends AppDomainError {
  constructor(cap = 200) {
    super(
      ErrorCode.CONFLICT,
      `Maximum saved products limit (${cap}) reached`,
      AppErrorKind.CONFLICT,
    );
  }
}
