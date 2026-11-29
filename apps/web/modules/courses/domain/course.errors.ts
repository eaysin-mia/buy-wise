import "server-only"

import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from "@/infra/errors/app-error"

export const COURSE_ERROR_CODES = {
  NOT_FOUND: "COURSE_NOT_FOUND",
  SLUG_CONFLICT: "COURSE_SLUG_CONFLICT",
  FORBIDDEN: "COURSE_FORBIDDEN",
} as const

export class CourseNotFoundError extends NotFoundError {
  constructor(message = "Course not found") {
    super(message, COURSE_ERROR_CODES.NOT_FOUND)
  }
}

export class CourseSlugConflictError extends ConflictError {
  constructor(slug: string) {
    super(
      `A course with slug "${slug}" already exists`,
      COURSE_ERROR_CODES.SLUG_CONFLICT
    )
  }
}

export class CourseForbiddenError extends ForbiddenError {
  constructor(message = "You do not have permission to access this course") {
    super(message, COURSE_ERROR_CODES.FORBIDDEN)
  }
}
