import { getSessionCookie } from "better-auth/cookies"
import { NextResponse, type NextRequest } from "next/server"

import { APP_ROUTES } from "@/constants/app-routes"

const PROTECTED_PREFIXES = [
  APP_ROUTES.ACCOUNT,
  APP_ROUTES.WATCHLIST,
  APP_ROUTES.SETTINGS,
  APP_ROUTES.ADMIN,
]

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl
  const isProtected = PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  )

  if (isProtected && !getSessionCookie(request)) {
    const signInUrl = new URL(APP_ROUTES.SIGN_IN, request.url)
    signInUrl.searchParams.set("redirectTo", pathname)
    return NextResponse.redirect(signInUrl)
  }

  const requestHeaders = new Headers(request.headers)
  const requestId = requestHeaders.get("x-request-id") || crypto.randomUUID()
  requestHeaders.set("x-request-id", requestId)

  const response = NextResponse.next({
    request: { headers: requestHeaders },
  })

  response.headers.set("x-request-id", requestId)
  return response
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|api/|v1/).*)"],
}
