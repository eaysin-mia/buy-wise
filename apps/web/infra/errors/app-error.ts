import "server-only"

export class AppError extends Error {
  readonly statusCode: number
  readonly code: string
  readonly details?: unknown

  constructor(
    message: string,
    options: {
      statusCode?: number
      code?: string
      details?: unknown
    } = {}
  ) {
    super(message)
    this.name = new.target.name
    this.statusCode = options.statusCode ?? 500
    this.code = options.code ?? "INTERNAL_ERROR"
    this.details = options.details
  }
}

export class ValidationError extends AppError {
  constructor(
    message = "Validation failed",
    details?: unknown,
    code = "VALIDATION_ERROR"
  ) {
    super(message, { statusCode: 400, code, details })
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = "Authentication required", code = "UNAUTHORIZED") {
    super(message, { statusCode: 401, code })
  }
}

export class ForbiddenError extends AppError {
  constructor(
    message = "You do not have permission to perform this action",
    code = "FORBIDDEN"
  ) {
    super(message, { statusCode: 403, code })
  }
}

export class NotFoundError extends AppError {
  constructor(message = "Resource not found", code = "NOT_FOUND") {
    super(message, { statusCode: 404, code })
  }
}

export class ConflictError extends AppError {
  constructor(message = "Resource conflict", code = "CONFLICT") {
    super(message, { statusCode: 409, code })
  }
}
