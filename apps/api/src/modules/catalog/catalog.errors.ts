import { HttpStatus } from '@nestjs/common';
import { ErrorCode } from '@buywise/dtos';
import { DomainError } from '#infra/http/http-exception.filter.js';

export class BrandSlugConflictError extends DomainError {
  constructor(slug: string) {
    super(
      ErrorCode.CONFLICT,
      `Brand with slug "${slug}" already exists`,
      HttpStatus.CONFLICT,
    );
  }
}

export class BrandSlugImmutableError extends DomainError {
  constructor() {
    super(
      ErrorCode.VALIDATION_ERROR,
      'Brand slug cannot be modified after creation',
      HttpStatus.UNPROCESSABLE_ENTITY,
    );
  }
}

export class CategorySlugConflictError extends DomainError {
  constructor(slug: string) {
    super(
      ErrorCode.CONFLICT,
      `Category with slug "${slug}" already exists`,
      HttpStatus.CONFLICT,
    );
  }
}

export class CategoryNotLeafError extends DomainError {
  constructor(categoryId: string) {
    super(
      ErrorCode.VALIDATION_ERROR,
      `Category "${categoryId}" is not a leaf category`,
      HttpStatus.UNPROCESSABLE_ENTITY,
    );
  }
}

export class SpecDefinitionConflictError extends DomainError {
  constructor(key: string) {
    super(
      ErrorCode.CONFLICT,
      `SpecDefinition with key "${key}" already exists in this category`,
      HttpStatus.CONFLICT,
    );
  }
}

export class ProductSlugConflictError extends DomainError {
  constructor(slug: string) {
    super(
      ErrorCode.CONFLICT,
      `Product with slug "${slug}" already exists`,
      HttpStatus.CONFLICT,
    );
  }
}

export class VariantKeyConflictError extends DomainError {
  constructor(variantKey: string) {
    super(
      ErrorCode.CONFLICT,
      `ProductVariant with key "${variantKey}" already exists`,
      HttpStatus.CONFLICT,
    );
  }
}

export class IdentifierConflictError extends DomainError {
  constructor(type: string, value: string) {
    super(
      ErrorCode.CONFLICT,
      `ProductIdentifier ${type}:${value} is already assigned`,
      HttpStatus.CONFLICT,
    );
  }
}

export class CatalogEntityNotFoundError extends DomainError {
  constructor(entity: string, idOrSlug: string) {
    super(
      ErrorCode.NOT_FOUND,
      `${entity} "${idOrSlug}" not found`,
      HttpStatus.NOT_FOUND,
    );
  }
}

export class CatalogMergeError extends DomainError {
  constructor(message: string) {
    super(ErrorCode.VALIDATION_ERROR, message, HttpStatus.UNPROCESSABLE_ENTITY);
  }
}
