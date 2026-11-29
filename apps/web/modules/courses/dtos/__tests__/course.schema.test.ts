// @vitest-environment node
import { describe, expect, it } from "vitest"

import {
  createCourseSchema,
  listCoursesQuerySchema,
} from "@/modules/courses/dtos/course.schema"

describe("course schemas", () => {
  it("applies defaults for valid createCourseSchema input", () => {
    const parsed = createCourseSchema.parse({
      title: "  TypeScript Patterns  ",
      slug: "typescript-patterns",
    })

    expect(parsed).toEqual({
      title: "TypeScript Patterns",
      slug: "typescript-patterns",
      description: "",
      priceInCents: 0,
      status: "draft",
    })
  })

  it("rejects invalid course slugs", () => {
    const result = createCourseSchema.safeParse({
      title: "Bad Slug Course",
      slug: "Bad_Slug!",
    })

    expect(result.success).toBe(false)
  })

  it("coerces pagination params and enforces limits", () => {
    expect(listCoursesQuerySchema.parse({ page: "2", limit: "20" })).toEqual({
      page: 2,
      limit: 20,
    })
    expect(listCoursesQuerySchema.safeParse({ limit: "100" }).success).toBe(
      false
    )
  })
})
