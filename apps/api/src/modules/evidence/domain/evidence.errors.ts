import { ErrorCode } from '@buywise/dtos';
import {
  AppDomainError,
  AppErrorKind,
} from '#infra/errors/app-domain.error.js';

export class EvidenceNotFoundError extends AppDomainError {
  constructor(id: string) {
    super(
      ErrorCode.NOT_FOUND,
      `Evidence "${id}" was not found`,
      AppErrorKind.NOT_FOUND,
    );
  }
}
