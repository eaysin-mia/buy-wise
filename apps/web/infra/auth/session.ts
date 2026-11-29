import "server-only"

import { cache } from "react"
import { headers } from "next/headers"
import { redirect } from "next/navigation"

import { isAdminRole } from "@/infra/auth/rbac"
import { ForbiddenError, UnauthorizedError } from "@/infra/errors/app-error"
import { auth, type Session } from "@/lib/auth"

export const DEFAULT_AUTH_REDIRECT = "/settings/account"

/**
 * Resolve a safe same-origin redirect path, falling back to the default
 * authenticated destination when missing or potentially external.
 */
export function getSafeRedirectTo(
  redirectTo?: string,
  fallback = DEFAULT_AUTH_REDIRECT
) {
  if (
    redirectTo &&
    redirectTo.startsWith("/") &&
    !redirectTo.startsWith("//")
  ) {
    return redirectTo
  }

  return fallback
}

/**
 * Request-memoized server session reader using React cache().
 */
export const getCurrentSession = cache(async (): Promise<Session | null> => {
  return auth.api.getSession({ headers: await headers() }).catch(() => null)
})

export async function getCurrentUser() {
  const session = await getCurrentSession()
  return session?.user ?? null
}

/**
 * Require an authenticated session for Server Component pages, redirecting to sign-in otherwise.
 */
export async function requirePageSession(redirectTo: string): Promise<Session> {
  const session = await getCurrentSession()
  if (!session) {
    redirect(`/auth/sign-in?redirectTo=${encodeURIComponent(redirectTo)}`)
  }
  return session
}

/**
 * Require an authenticated user for API routes and Server Actions.
 */
export async function requireUser() {
  const session = await getCurrentSession()
  if (!session) {
    throw new UnauthorizedError()
  }
  return session.user
}

/**
 * Require an admin user for API routes and Server Actions.
 */
export async function requireAdmin() {
  const user = await requireUser()
  if (!isAdminRole(user.role)) {
    throw new ForbiddenError("Admin access required")
  }
  return user
}

/**
 * Redirect non-anonymous authenticated users away from guest-only auth routes.
 */
export async function redirectIfAuthenticated(redirectTo?: string) {
  const session = await getCurrentSession()
  if (session && !session.user.isAnonymous) {
    redirect(getSafeRedirectTo(redirectTo))
  }
}
