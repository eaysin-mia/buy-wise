import { z } from "zod"
import { AdminActionSchema, AuditTargetTypeSchema } from "../enums.js"
import {
  CursorPaginationQuerySchema,
  createCursorPaginatedSchema,
} from "../pagination.dto.js"
import { IsoDateTimeSchema, ObjectIdStringSchema } from "../primitives.js"

export const AdminAuditLogSchema = z.object({
  id: ObjectIdStringSchema,
  actorUserId: z.string().min(1),
  action: AdminActionSchema,
  targetType: AuditTargetTypeSchema,
  targetId: z.string().min(1),
  summary: z.string().min(1).max(500),
  before: z.record(z.string(), z.unknown()).optional(),
  after: z.record(z.string(), z.unknown()).optional(),
  ip: z.string().optional(),
  createdAt: IsoDateTimeSchema,
})

export type AdminAuditLogDto = z.infer<typeof AdminAuditLogSchema>

export const CreateAdminAuditLogSchema = AdminAuditLogSchema.omit({
  id: true,
  createdAt: true,
})

export type CreateAdminAuditLogDto = z.infer<typeof CreateAdminAuditLogSchema>

export const AuditLogQuerySchema = CursorPaginationQuerySchema.extend({
  targetType: AuditTargetTypeSchema.optional(),
  targetId: z.string().min(1).optional(),
  actorUserId: z.string().min(1).optional(),
})

export type AuditLogQueryDto = z.infer<typeof AuditLogQuerySchema>

export const AuditLogListResponseSchema =
  createCursorPaginatedSchema(AdminAuditLogSchema)

export type AuditLogListResponseDto = z.infer<typeof AuditLogListResponseSchema>

export const StorageStatsResponseSchema = z.object({
  dataSizeBytes: z.number().int().nonnegative(),
  indexSizeBytes: z.number().int().nonnegative(),
  totalBytes: z.number().int().nonnegative(),
  limitBytes: z.number().int().positive(),
  usagePercent: z.number().min(0),
  limitReached: z.boolean(),
})
export type StorageStatsResponseDto = z.infer<
  typeof StorageStatsResponseSchema
>
