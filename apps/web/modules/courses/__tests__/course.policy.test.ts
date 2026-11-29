// @vitest-environment node
import { describe, expect, it } from "vitest"

import { coursePolicy } from "@/modules/courses/domain/course.policy"
import type { CourseDTO } from "@/modules/courses/dtos/course.dto"

const sampleCourse: CourseDTO = {
  id: "course-1",
  title: "Next.js Architecture",
  slug: "nextjs-architecture",
  description: "Clean architecture course",
  priceInCents: 0,
  status: "draft",
  authorId: "author-1",
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
}

describe("coursePolicy", () => {
  it("denies guests from viewing draft courses", () => {
    expect(coursePolicy.canView(sampleCourse, null)).toBe(false)
  })

  it("allows admins and course authors to view and manage draft courses", () => {
    expect(
      coursePolicy.canView(sampleCourse, { id: "author-1", role: "user" })
    ).toBe(true)
    expect(
      coursePolicy.canManage(sampleCourse, { id: "admin-1", role: "admin" })
    ).toBe(true)
  })
})
