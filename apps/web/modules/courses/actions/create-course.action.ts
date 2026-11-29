"use server"

import { requireAdmin } from "@/infra/auth/session"
import { CACHE_TAGS, revalidateCacheTag } from "@/infra/cache/cache-tags"
import { AppError } from "@/infra/errors/app-error"
import { courseDomain } from "@/modules/courses/domain/course.domain"
import type { CourseDTO } from "@/modules/courses/dtos/course.dto"
import { createCourseSchema } from "@/modules/courses/dtos/course.schema"
import type { ActionResult } from "@/types"

export async function createCourseAction(
  input: unknown
): Promise<ActionResult<CourseDTO>> {
  try {
    const admin = await requireAdmin()
    const parsed = createCourseSchema.safeParse(input)

    if (!parsed.success) {
      return {
        ok: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid course data",
          fieldErrors: parsed.error.flatten().fieldErrors,
        },
      }
    }

    const data = await courseDomain.createCourse(parsed.data, admin.id)
    revalidateCacheTag(CACHE_TAGS.courses)
    return { ok: true, data }
  } catch (error) {
    if (error instanceof AppError) {
      return {
        ok: false,
        error: { code: error.code, message: error.message },
      }
    }
    return {
      ok: false,
      error: { code: "INTERNAL_ERROR", message: "Failed to create course" },
    }
  }
}
