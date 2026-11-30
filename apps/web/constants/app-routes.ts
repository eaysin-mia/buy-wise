export const APP_ROUTES = {
  HOME: "/",
  SEARCH: "/search",
  COMPARE: "/compare",
  PRODUCT: (slug: string) => `/p/${encodeURIComponent(slug)}`,
  ALTERNATIVES: (slug: string) => `/alternatives/${encodeURIComponent(slug)}`,
  RESEARCH: "/research",
  RESEARCH_SESSION: (id: string) => `/research/${encodeURIComponent(id)}`,

  ACCOUNT: "/settings/account",
  WATCHLIST: "/watchlist",
  SETTINGS: "/settings",
  SETTINGS_SECURITY: "/settings/security",

  ADMIN: "/admin",
  ADMIN_USERS: "/admin/users",

  SIGN_IN: "/auth/sign-in",
  SIGN_UP: "/auth/sign-up",
} as const
