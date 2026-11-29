import "server-only"

import { isAdminRole } from "@/infra/auth/rbac"
import type { CourseDTO } from "@/modules/courses/dtos/course.dto"

export interface PolicyActor {
  id: string
  role?: string | null
}

export const coursePolicy = {
  canView(course: CourseDTO, actor?: PolicyActor | null): boolean {
    if (course.status === "published") return true
    if (!actor) return false
    return isAdminRole(actor.role) || course.authorId === actor.id
  },

  canManage(course: CourseDTO, actor: PolicyActor): boolean {
    return isAdminRole(actor.role) || course.authorId === actor.id
  },
}
