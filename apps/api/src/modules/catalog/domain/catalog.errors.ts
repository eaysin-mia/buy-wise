import { ErrorCode } from '@buywise/dtos';
import {
  AppDomainError,
  AppErrorKind,
} from '#infra/errors/app-domain.error.js';

export class BrandSlugConflictError extends AppDomainError {
  constructor(slug: string) {
    super(
      ErrorCode.CONFLICT,
      `Brand with slug "${slug}" already exists`,
      AppErrorKind.CONFLICT,
    );
  }
}

export class BrandSlugImmutableError extends AppDomainError {
  constructor() {
    super(
      ErrorCode.VALIDATION_ERROR,
      'Brand slug cannot be modified after creation',
      AppErrorKind.UNPROCESSABLE,
    );
  }
}

export class CategorySlugConflictError extends AppDomainError {
  constructor(slug: string) {
    super(
      ErrorCode.CONFLICT,
      `Category with slug "${slug}" already exists`,
      AppErrorKind.CONFLICT,
    );
  }
}

export class CategoryNotLeafError extends AppDomainError {
  constructor(categoryId: string) {
    super(
      ErrorCode.VALIDATION_ERROR,
      `Category "${categoryId}" is not a leaf category`,
      AppErrorKind.UNPROCESSABLE,
    );
  }
}

export class SpecDefinitionConflictError extends AppDomainError {
  constructor(key: string) {
    super(
      ErrorCode.CONFLICT,
      `SpecDefinition with key "${key}" already exists in this category`,
      AppErrorKind.CONFLICT,
    );
  }
}

export class ProductSlugConflictError extends AppDomainError {
  constructor(slug: string) {
    super(
      ErrorCode.CONFLICT,
      `Product with slug "${slug}" already exists`,
      AppErrorKind.CONFLICT,
    );
  }
}

export class VariantKeyConflictError extends AppDomainError {
  constructor(variantKey: string) {
    super(
      ErrorCode.CONFLICT,
      `ProductVariant with key "${variantKey}" already exists`,
      AppErrorKind.CONFLICT,
    );
  }
}

export class IdentifierConflictError extends AppDomainError {
  constructor(type: string, value: string) {
    super(
      ErrorCode.CONFLICT,
      `ProductIdentifier ${type}:${value} is already assigned`,
      AppErrorKind.CONFLICT,
    );
  }
}

export class CatalogEntityNotFoundError extends AppDomainError {
  constructor(entity: string, idOrSlug: string) {
    super(
      ErrorCode.NOT_FOUND,
      `${entity} "${idOrSlug}" not found`,
      AppErrorKind.NOT_FOUND,
    );
  }
}

export class CatalogMergeError extends AppDomainError {
  constructor(message: string) {
    super(ErrorCode.VALIDATION_ERROR, message, AppErrorKind.UNPROCESSABLE);
  }
}
