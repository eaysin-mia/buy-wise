export class ApiError extends Error {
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

export class UnauthorizedError extends ApiError {
  constructor(message = "Authentication required", code = "UNAUTHORIZED") {
    super(message, { statusCode: 401, code })
  }
}

export class ForbiddenError extends ApiError {
  constructor(
    message = "You do not have permission to perform this action",
    code = "FORBIDDEN"
  ) {
    super(message, { statusCode: 403, code })
  }
}
