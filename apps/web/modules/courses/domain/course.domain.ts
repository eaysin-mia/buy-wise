import "server-only"

import { eventBus } from "@/infra/events/event-bus"
import {
  CourseForbiddenError,
  CourseNotFoundError,
  CourseSlugConflictError,
} from "@/modules/courses/domain/course.errors"
import {
  coursePolicy,
  type PolicyActor,
} from "@/modules/courses/domain/course.policy"
import type {
  CourseDTO,
  CreateCourseDTO,
  ListCoursesQueryDTO,
  PaginatedCoursesDTO,
  UpdateCourseDTO,
} from "@/modules/courses/dtos/course.dto"
import {
  COURSE_EVENTS,
  type CoursePublishedPayload,
} from "@/modules/courses/events/on-course-published.event"
import { courseRepository } from "@/modules/courses/repositories/course.repository"

export const courseDomain = {
  async listCourses(query: ListCoursesQueryDTO): Promise<PaginatedCoursesDTO> {
    return courseRepository.list(query)
  },

  async getCourseById(
    id: string,
    actor?: PolicyActor | null
  ): Promise<CourseDTO> {
    const course = await courseRepository.findById(id)
    if (!course) {
      throw new CourseNotFoundError()
    }
    if (!coursePolicy.canView(course, actor)) {
      throw new CourseForbiddenError("You cannot view this course")
    }
    return course
  },

  async createCourse(
    input: CreateCourseDTO,
    authorId: string
  ): Promise<CourseDTO> {
    const existing = await courseRepository.findBySlug(input.slug)
    if (existing) {
      throw new CourseSlugConflictError(input.slug)
    }

    const created = await courseRepository.create({ ...input, authorId })

    if (created.status === "published") {
      await eventBus.emit<CoursePublishedPayload>(COURSE_EVENTS.PUBLISHED, {
        courseId: created.id,
        slug: created.slug,
        authorId: created.authorId,
      })
    }

    return created
  },

  async updateCourse(
    id: string,
    input: UpdateCourseDTO,
    actor: PolicyActor
  ): Promise<CourseDTO> {
    const existingCourse = await courseRepository.findById(id)
    if (!existingCourse) {
      throw new CourseNotFoundError()
    }
    if (!coursePolicy.canManage(existingCourse, actor)) {
      throw new CourseForbiddenError("You cannot modify this course")
    }

    if (input.slug) {
      const slugMatch = await courseRepository.findBySlug(input.slug)
      if (slugMatch && slugMatch.id !== id) {
        throw new CourseSlugConflictError(input.slug)
      }
    }

    const updated = await courseRepository.update(id, input)
    if (!updated) {
      throw new CourseNotFoundError()
    }

    if (
      existingCourse.status !== "published" &&
      updated.status === "published"
    ) {
      await eventBus.emit<CoursePublishedPayload>(COURSE_EVENTS.PUBLISHED, {
        courseId: updated.id,
        slug: updated.slug,
        authorId: updated.authorId,
      })
    }

    return updated
  },

  async deleteCourse(id: string, actor: PolicyActor): Promise<void> {
    const existingCourse = await courseRepository.findById(id)
    if (!existingCourse) {
      throw new CourseNotFoundError()
    }
    if (!coursePolicy.canManage(existingCourse, actor)) {
      throw new CourseForbiddenError("You cannot delete this course")
    }

    const deleted = await courseRepository.softDelete(id)
    if (!deleted) {
      throw new CourseNotFoundError()
    }
  },
}
