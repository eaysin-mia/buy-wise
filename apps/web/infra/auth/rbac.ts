export type AppRole = "user" | "admin"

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
