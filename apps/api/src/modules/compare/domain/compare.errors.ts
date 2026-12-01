import { ErrorCode } from '@buywise/dtos';
import {
  AppDomainError,
  AppErrorKind,
} from '#infra/errors/app-domain.error.js';

export class CompareVariantNotFoundError extends AppDomainError {
  constructor(variantId: string) {
    super(ErrorCode.NOT_FOUND, `Variant not found: ${variantId}`, {
      kind: AppErrorKind.NOT_FOUND,
    });
  }
}
