export const API_ROUTES = {
  AUTH_SESSION: "/api/auth/get-session",

  SEARCH: "/v1/search",
  CATEGORIES: "/v1/categories",
  PRODUCTS: "/v1/products",
  PRODUCTS_RESOLVE: "/v1/products/resolve",
  PRODUCT_BY_SLUG: (slug: string) => `/v1/products/${encodeURIComponent(slug)}`,
  PRODUCT_REFRESH: (id: string) =>
    `/v1/products/${encodeURIComponent(id)}/refresh`,
  COMPARE: "/v1/compare",
  OUT_REDIRECT: (listingId: string) =>
    `/v1/out/${encodeURIComponent(listingId)}`,

  RESEARCH: "/v1/research",
  RESEARCH_BY_ID: (id: string) => `/v1/research/${encodeURIComponent(id)}`,
  RESEARCH_CLARIFY: (id: string) =>
    `/v1/research/${encodeURIComponent(id)}/clarify`,
  RESEARCH_CANCEL: (id: string) =>
    `/v1/research/${encodeURIComponent(id)}/cancel`,
  RESEARCH_REPORT: (id: string) =>
    `/v1/research/${encodeURIComponent(id)}/report`,
  RESEARCH_REGENERATE: (id: string) =>
    `/v1/research/${encodeURIComponent(id)}/regenerate`,
  RESEARCH_MESSAGES: (id: string) =>
    `/v1/research/${encodeURIComponent(id)}/messages`,
  RESEARCH_SHARE: (id: string) =>
    `/v1/research/${encodeURIComponent(id)}/share`,
  RESEARCH_SHARED_REPORT: (token: string) =>
    `/v1/research/share/${encodeURIComponent(token)}`,

  ME_PREFERENCES: "/v1/me/preferences",
  ME_SAVED: "/v1/me/saved",
  ME_SAVED_BY_ID: (id: string) => `/v1/me/saved/${encodeURIComponent(id)}`,
  ME_WATCHLIST: "/v1/me/watchlist",
  ME_ALERTS: "/v1/me/alerts",
  ME_NOTIFICATIONS: "/v1/me/notifications",
  ME_NOTIFICATIONS_READ_ALL: "/v1/me/notifications/read-all",
  ME_NOTIFICATION_READ: (id: string) =>
    `/v1/me/notifications/${encodeURIComponent(id)}/read`,
} as const
