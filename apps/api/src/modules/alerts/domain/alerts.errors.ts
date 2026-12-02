import { ErrorCode } from '@buywise/dtos';
import {
  AppDomainError,
  AppErrorKind,
} from '#infra/errors/app-domain.error.js';

export class AlertNotFoundError extends AppDomainError {
  constructor(id: string) {
    super(
      ErrorCode.NOT_FOUND,
      `Price alert ${id} not found`,
      AppErrorKind.NOT_FOUND,
    );
  }
}

export class AlertVariantNotFoundError extends AppDomainError {
  constructor(variantId: string) {
    super(
      ErrorCode.NOT_FOUND,
      `Product variant ${variantId} not found`,
      AppErrorKind.NOT_FOUND,
    );
  }
}

export class AlertBaselineMissingError extends AppDomainError {
  constructor(variantId: string) {
    super(
      ErrorCode.VALIDATION_ERROR,
      `Cannot create PERCENT_DROP alert for variant ${variantId} without an active lowest price`,
      AppErrorKind.BAD_REQUEST,
    );
  }
}

export class AlertCapReachedError extends AppDomainError {
  constructor(cap = 50) {
    super(
      ErrorCode.CONFLICT,
      `Maximum active alerts limit (${cap}) reached`,
      AppErrorKind.CONFLICT,
    );
  }
}

export class NotificationNotFoundError extends AppDomainError {
  constructor(id: string) {
    super(
      ErrorCode.NOT_FOUND,
      `Notification ${id} not found`,
      AppErrorKind.NOT_FOUND,
    );
  }
}

export class PushSubscriptionNotFoundError extends AppDomainError {
  constructor(id: string) {
    super(
      ErrorCode.NOT_FOUND,
      `Push subscription ${id} not found`,
      AppErrorKind.NOT_FOUND,
    );
  }
}
