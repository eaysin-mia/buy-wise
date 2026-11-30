import { z } from "zod"

export const CursorPaginationQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  cursor: z.string().min(1).optional(),
})

export type CursorPaginationQueryDto = z.infer<
  typeof CursorPaginationQuerySchema
>

export function createCursorPaginatedSchema<T extends z.ZodTypeAny>(
  itemSchema: T,
) {
  return z.object({
    items: z.array(itemSchema),
    nextCursor: z.string().nullable(),
  })
}
