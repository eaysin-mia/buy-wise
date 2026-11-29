import "server-only"

import type { WithId } from "mongodb"

import type { CourseDTO } from "@/modules/courses/dtos/course.dto"
import type { CourseDocument } from "@/modules/courses/repositories/course.model"

export function mapCourseToDTO(doc: WithId<CourseDocument>): CourseDTO {
  return {
    id: doc._id.toHexString(),
    title: doc.title,
    slug: doc.slug,
    description: doc.description,
    priceInCents: doc.priceInCents,
    status: doc.status,
    authorId: doc.authorId,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  }
}
