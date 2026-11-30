import "server-only"

import { cache } from "react"
import { headers } from "next/headers"
import { redirect } from "next/navigation"

import { API_ROUTES } from "@/constants/api-routes"
import { APP_ROUTES } from "@/constants/app-routes"
import { isAdminRole } from "@/features/auth/rbac"
import { ForbiddenError, UnauthorizedError } from "@/lib/api-errors"
import { env } from "@/lib/env"

export interface SessionUser {
  id: string
  email: string
  name: string
  image?: string | null
  role?: string | null
  isAnonymous?: boolean | null
  emailVerified?: boolean
}

export interface Session {
  user: SessionUser
  session: {
    id: string
    userId: string
    expiresAt: string
  }
}

export const DEFAULT_AUTH_REDIRECT = APP_ROUTES.ACCOUNT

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
 * Request-memoized server session reader forwarding incoming cookies to apps/api.
 */
export const getCurrentSession = cache(async (): Promise<Session | null> => {
  try {
    const incomingHeaders = await headers()
    const cookie = incomingHeaders.get("cookie")
    if (!cookie) return null

    const response = await fetch(`${env.API_URL}${API_ROUTES.AUTH_SESSION}`, {
      headers: { cookie },
      cache: "no-store",
    })

    if (!response.ok) return null
    const data = (await response.json()) as Session | null
    return data?.user ? data : null
  } catch {
    return null
  }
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
    redirect(
      `${APP_ROUTES.SIGN_IN}?redirectTo=${encodeURIComponent(redirectTo)}`
    )
  }
  return session
}

/**
 * Require an authenticated user for Server Actions.
 */
export async function requireUser() {
  const session = await getCurrentSession()
  if (!session) {
    throw new UnauthorizedError()
  }
  return session.user
}

/**
 * Require an admin user for Server Actions.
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
