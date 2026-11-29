// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest"

const mockRequireAdmin = vi.fn()
const mockGetCurrentUser = vi.fn()
const mockRevalidateCacheTag = vi.fn()
const mockEmit = vi.fn()
const mockRepo = {
  list: vi.fn(),
  findById: vi.fn(),
  findBySlug: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  softDelete: vi.fn(),
}

vi.mock("@/infra/auth/session", () => ({
  requireAdmin: mockRequireAdmin,
  getCurrentUser: mockGetCurrentUser,
}))

vi.mock("@/infra/cache/cache-tags", () => ({
  CACHE_TAGS: {
    courses: "courses",
    course: (id: string) => `course:${id}`,
  },
  revalidateCacheTag: mockRevalidateCacheTag,
}))

vi.mock("@/infra/events/event-bus", () => ({
  eventBus: { emit: mockEmit },
}))

vi.mock("@/modules/courses/repositories/course.repository", () => ({
  courseRepository: mockRepo,
}))

const { courseController } =
  await import("@/modules/courses/controllers/course.controller")

describe("courseController integration", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("creates a course when admin is authenticated and slug is unique", async () => {
    mockRequireAdmin.mockResolvedValue({ id: "admin-1", role: "admin" })
    mockRepo.findBySlug.mockResolvedValue(null)
    mockRepo.create.mockResolvedValue({
      id: "course-1",
      title: "Next.js 16 Deep Dive",
      slug: "nextjs-16-deep-dive",
      description: "",
      priceInCents: 0,
      status: "published",
      authorId: "admin-1",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    })

    const req = new Request("http://localhost:3000/api/v1/courses", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        title: "Next.js 16 Deep Dive",
        slug: "nextjs-16-deep-dive",
        status: "published",
      }),
    })

    const res = await courseController.create(req)
    expect(res.status).toBe(201)
    expect(mockRevalidateCacheTag).toHaveBeenCalledWith("courses")
    expect(mockEmit).toHaveBeenCalledTimes(1)
  })

  it("returns 409 when creating a course with a duplicate slug", async () => {
    mockRequireAdmin.mockResolvedValue({ id: "admin-1", role: "admin" })
    mockRepo.findBySlug.mockResolvedValue({ id: "existing" })

    const req = new Request("http://localhost:3000/api/v1/courses", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        title: "Duplicate",
        slug: "duplicate-slug",
      }),
    })

    const res = await courseController.create(req)
    expect(res.status).toBe(409)
  })

  it("returns 403 when a guest requests a draft course", async () => {
    mockGetCurrentUser.mockResolvedValue(null)
    mockRepo.findById.mockResolvedValue({
      id: "course-1",
      title: "Secret Draft",
      slug: "secret-draft",
      description: "",
      priceInCents: 0,
      status: "draft",
      authorId: "author-1",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    })

    const res = await courseController.getById("course-1")
    expect(res.status).toBe(403)
  })
})
