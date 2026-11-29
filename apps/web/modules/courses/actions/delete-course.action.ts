"use server"

import { requireAdmin } from "@/infra/auth/session"
import { CACHE_TAGS, revalidateCacheTag } from "@/infra/cache/cache-tags"
import { AppError } from "@/infra/errors/app-error"
import { courseDomain } from "@/modules/courses/domain/course.domain"
import type { ActionResult } from "@/types"

export async function deleteCourseAction(
  courseId: string
): Promise<ActionResult<{ id: string }>> {
  try {
    const admin = await requireAdmin()
    await courseDomain.deleteCourse(courseId, admin)
    revalidateCacheTag(CACHE_TAGS.courses)
    revalidateCacheTag(CACHE_TAGS.course(courseId))
    return { ok: true, data: { id: courseId } }
  } catch (error) {
    if (error instanceof AppError) {
      return {
        ok: false,
        error: { code: error.code, message: error.message },
      }
    }
    return {
      ok: false,
      error: { code: "INTERNAL_ERROR", message: "Failed to delete course" },
    }
  }
}
