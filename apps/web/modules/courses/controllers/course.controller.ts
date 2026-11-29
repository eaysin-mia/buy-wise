import "server-only"

import { getCurrentUser, requireAdmin } from "@/infra/auth/session"
import { CACHE_TAGS, revalidateCacheTag } from "@/infra/cache/cache-tags"
import { mapErrorToResponse } from "@/infra/errors/http-error.mapper"
import { courseDomain } from "@/modules/courses/domain/course.domain"
import {
  createCourseSchema,
  listCoursesQuerySchema,
  updateCourseSchema,
} from "@/modules/courses/dtos/course.schema"

export const courseController = {
  async list(req: Request) {
    try {
      const url = new URL(req.url)
      const query = listCoursesQuerySchema.parse(
        Object.fromEntries(url.searchParams.entries())
      )
      const data = await courseDomain.listCourses(query)
      return Response.json(data)
    } catch (error) {
      return mapErrorToResponse(error)
    }
  },

  async create(req: Request) {
    try {
      const admin = await requireAdmin()
      const body = await req.json()
      const input = createCourseSchema.parse(body)
      const course = await courseDomain.createCourse(input, admin.id)
      revalidateCacheTag(CACHE_TAGS.courses)
      return Response.json(course, { status: 201 })
    } catch (error) {
      return mapErrorToResponse(error)
    }
  },

  async getById(id: string) {
    try {
      const user = await getCurrentUser()
      const course = await courseDomain.getCourseById(id, user)
      return Response.json(course)
    } catch (error) {
      return mapErrorToResponse(error)
    }
  },

  async update(req: Request, id: string) {
    try {
      const admin = await requireAdmin()
      const body = await req.json()
      const input = updateCourseSchema.parse(body)
      const course = await courseDomain.updateCourse(id, input, admin)
      revalidateCacheTag(CACHE_TAGS.courses)
      revalidateCacheTag(CACHE_TAGS.course(id))
      return Response.json(course)
    } catch (error) {
      return mapErrorToResponse(error)
    }
  },

  async remove(id: string) {
    try {
      const admin = await requireAdmin()
      await courseDomain.deleteCourse(id, admin)
      revalidateCacheTag(CACHE_TAGS.courses)
      revalidateCacheTag(CACHE_TAGS.course(id))
      return Response.json({ ok: true })
    } catch (error) {
      return mapErrorToResponse(error)
    }
  },
}
