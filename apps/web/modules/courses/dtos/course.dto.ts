import type { z } from "zod"

import type { PaginatedResult } from "@/types"
import type {
  courseStatusSchema,
  createCourseSchema,
  listCoursesQuerySchema,
  updateCourseSchema,
} from "@/modules/courses/dtos/course.schema"

export type CourseStatus = z.infer<typeof courseStatusSchema>
export type CreateCourseDTO = z.infer<typeof createCourseSchema>
export type UpdateCourseDTO = z.infer<typeof updateCourseSchema>
export type ListCoursesQueryDTO = z.infer<typeof listCoursesQuerySchema>

export interface CourseDTO {
  id: string
  title: string
  slug: string
  description: string
  priceInCents: number
  status: CourseStatus
  authorId: string
  createdAt: string
  updatedAt: string
}

export type PaginatedCoursesDTO = PaginatedResult<CourseDTO>
