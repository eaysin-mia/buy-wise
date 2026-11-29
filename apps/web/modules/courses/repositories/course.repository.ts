import "server-only"

import {
  MongoServerError,
  ObjectId,
  type ClientSession,
  type Filter,
} from "mongodb"

import {
  activeRecordFilter,
  buildAuditTimestamps,
} from "@/infra/db/base.repository"
import { CourseSlugConflictError } from "@/modules/courses/domain/course.errors"
import type {
  CourseDTO,
  CreateCourseDTO,
  ListCoursesQueryDTO,
  PaginatedCoursesDTO,
  UpdateCourseDTO,
} from "@/modules/courses/dtos/course.dto"
import { mapCourseToDTO } from "@/modules/courses/repositories/course.mapper"
import {
  getCourseCollection,
  type CourseDocument,
} from "@/modules/courses/repositories/course.model"

export const courseRepository = {
  async list(query: ListCoursesQueryDTO): Promise<PaginatedCoursesDTO> {
    const collection = getCourseCollection()
    const filter: Filter<CourseDocument> = activeRecordFilter<CourseDocument>(
      query.status ? { status: query.status } : {}
    )

    const skip = (query.page - 1) * query.limit
    const [docs, total] = await Promise.all([
      collection
        .find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(query.limit)
        .toArray(),
      collection.countDocuments(filter),
    ])

    return {
      items: docs.map(mapCourseToDTO),
      total,
      page: query.page,
      limit: query.limit,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    }
  },

  async findById(
    id: string,
    session?: ClientSession
  ): Promise<CourseDTO | null> {
    if (!ObjectId.isValid(id)) return null
    const doc = await getCourseCollection().findOne(
      activeRecordFilter<CourseDocument>({ _id: new ObjectId(id) }),
      { session }
    )
    return doc ? mapCourseToDTO(doc) : null
  },

  async findBySlug(
    slug: string,
    session?: ClientSession
  ): Promise<CourseDTO | null> {
    const doc = await getCourseCollection().findOne(
      activeRecordFilter<CourseDocument>({ slug }),
      { session }
    )
    return doc ? mapCourseToDTO(doc) : null
  },

  async create(
    input: CreateCourseDTO & { authorId: string },
    session?: ClientSession
  ): Promise<CourseDTO> {
    const doc: CourseDocument = {
      ...input,
      ...buildAuditTimestamps(),
    }

    try {
      const result = await getCourseCollection().insertOne(doc, { session })
      return mapCourseToDTO({ ...doc, _id: result.insertedId })
    } catch (error) {
      if (error instanceof MongoServerError && error.code === 11000) {
        throw new CourseSlugConflictError(input.slug)
      }
      throw error
    }
  },

  async update(
    id: string,
    input: UpdateCourseDTO,
    session?: ClientSession
  ): Promise<CourseDTO | null> {
    if (!ObjectId.isValid(id)) return null
    try {
      const doc = await getCourseCollection().findOneAndUpdate(
        activeRecordFilter<CourseDocument>({ _id: new ObjectId(id) }),
        { $set: { ...input, updatedAt: new Date() } },
        { returnDocument: "after", session }
      )
      return doc ? mapCourseToDTO(doc) : null
    } catch (error) {
      if (error instanceof MongoServerError && error.code === 11000) {
        throw new CourseSlugConflictError(input.slug ?? "")
      }
      throw error
    }
  },

  async softDelete(id: string, session?: ClientSession): Promise<boolean> {
    if (!ObjectId.isValid(id)) return false
    const now = new Date()
    const result = await getCourseCollection().updateOne(
      activeRecordFilter<CourseDocument>({ _id: new ObjectId(id) }),
      { $set: { deletedAt: now, updatedAt: now } },
      { session }
    )
    return result.modifiedCount > 0
  },
}
