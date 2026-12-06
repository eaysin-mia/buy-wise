export const APP_ROUTES = {
  HOME: "/",
  SEARCH: "/search",
  COMPARE: "/compare",
  PRODUCT: (slug: string) => `/p/${encodeURIComponent(slug)}`,
  ALTERNATIVES: (slug: string) => `/alternatives/${encodeURIComponent(slug)}`,
  RESEARCH: "/research",
  RESEARCH_WITH_QUERY: (q: string) =>
    q.trim() ? `/research?q=${encodeURIComponent(q.trim())}` : "/research",
  RESEARCH_SESSION: (id: string) => `/research/${encodeURIComponent(id)}`,
  RESEARCH_SHARE: (token: string) =>
    `/research/share/${encodeURIComponent(token)}`,

  ACCOUNT: "/settings/account",
  WATCHLIST: "/watchlist",
  SETTINGS: "/settings",
  SETTINGS_PATH: (path: string) => `/settings/${encodeURIComponent(path)}`,
  SETTINGS_SECURITY: "/settings/security",
  SETTINGS_PREFERENCES: "/settings/preferences",
  SETTINGS_NOTIFICATIONS: "/settings/notifications",

  ADMIN: "/admin",
  ADMIN_USERS: "/admin/users",

  AUTH: "/auth",
  SIGN_IN: "/auth/sign-in",
  SIGN_UP: "/auth/sign-up",

  TERMS: "/terms",
  PRIVACY: "/privacy",
} as const
