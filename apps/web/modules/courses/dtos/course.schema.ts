import { z } from "zod"

export const courseStatusSchema = z.enum(["draft", "published", "archived"])

export const createCourseSchema = z.object({
  title: z.string().trim().min(3).max(160),
  slug: z
    .string()
    .trim()
    .min(3)
    .max(120)
    .regex(
      /^[a-z0-9-]+$/,
      "Slug must contain lowercase letters, numbers, and hyphens"
    ),
  description: z.string().trim().max(2000).default(""),
  priceInCents: z.number().int().min(0).default(0),
  status: courseStatusSchema.default("draft"),
})

export const updateCourseSchema = createCourseSchema.partial()

export const listCoursesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
  status: courseStatusSchema.optional(),
})
