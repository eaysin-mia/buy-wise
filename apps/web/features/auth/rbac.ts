import type { UserRole } from "@buywise/dtos"

export type AppRole = UserRole

export function hasRole(
  roleString: string | null | undefined,
  targetRole: AppRole | string
): boolean {
  if (!roleString) return false
  return roleString.split(",").some((part) => part.trim() === targetRole)
}

export function isAdminRole(role?: string | null): boolean {
  return hasRole(role, "admin")
}

export function isEditorOrAdminRole(role?: string | null): boolean {
  return hasRole(role, "admin") || hasRole(role, "editor")
}
