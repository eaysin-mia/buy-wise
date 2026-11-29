import "server-only"

import { revalidateTag } from "next/cache"

export const CACHE_TAGS = {
  courses: "courses",
  course: (id: string) => `course:${id}`,
} as const

export function revalidateCacheTag(tag: string) {
  revalidateTag(tag, "default")
}
