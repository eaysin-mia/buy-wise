import "server-only"

import type { ObjectId } from "mongodb"

import type { SoftDeletableDocument } from "@/infra/db/base.repository"
import { getDb } from "@/infra/db/mongo-client"
import type { CourseStatus } from "@/modules/courses/dtos/course.dto"

export const COURSE_COLLECTION = "courses"

export interface CourseDocument extends SoftDeletableDocument {
  _id?: ObjectId
  title: string
  slug: string
  description: string
  priceInCents: number
  status: CourseStatus
  authorId: string
}

export function getCourseCollection() {
  return getDb().collection<CourseDocument>(COURSE_COLLECTION)
}
