import "server-only"

import { eventBus } from "@/infra/events/event-bus"
import { logger } from "@/infra/logger/logger"

export const COURSE_EVENTS = {
  PUBLISHED: "course.published",
} as const

export interface CoursePublishedPayload {
  courseId: string
  slug: string
  authorId: string
}

let registered = false

export function registerCourseEventHandlers() {
  if (registered) return
  registered = true

  eventBus.on<CoursePublishedPayload>(
    COURSE_EVENTS.PUBLISHED,
    async (payload) => {
      logger.info("Course published", {
        courseId: payload.courseId,
        slug: payload.slug,
        authorId: payload.authorId,
      })
    }
  )
}
