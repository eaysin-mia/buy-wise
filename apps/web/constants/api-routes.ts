export const API_ROUTES = {
  AUTH_SESSION: "/api/auth/get-session",
  AUTH_SOCIAL_SIGN_IN: "/api/auth/sign-in/social",

  SEARCH: "/v1/search",
  BRANDS: "/v1/brands",
  BRAND_BY_SLUG: (slug: string) => `/v1/brands/${encodeURIComponent(slug)}`,
  CATEGORIES: "/v1/categories",
  CATEGORY_BY_SLUG: (slug: string) =>
    `/v1/categories/${encodeURIComponent(slug)}`,
  SPEC_DEFINITIONS: "/v1/spec-definitions",
  SOURCES: "/v1/sources",
  PRODUCTS: "/v1/products",
  PRODUCTS_RESOLVE: "/v1/products/resolve",
  PRODUCT_BY_SLUG: (slug: string) => `/v1/products/${encodeURIComponent(slug)}`,
  PRODUCT_VARIANTS: (id: string) =>
    `/v1/products/${encodeURIComponent(id)}/variants`,
  PRODUCT_LISTINGS: (id: string) =>
    `/v1/products/${encodeURIComponent(id)}/listings`,
  PRODUCT_PRICE_SUMMARY: (id: string) =>
    `/v1/products/${encodeURIComponent(id)}/price-summary`,
  PRODUCT_PRICE_HISTORY: (id: string) =>
    `/v1/products/${encodeURIComponent(id)}/price-history`,
  PRODUCT_SPECS: (id: string) => `/v1/products/${encodeURIComponent(id)}/specs`,
  PRODUCT_EVIDENCE: (id: string) =>
    `/v1/products/${encodeURIComponent(id)}/evidence`,
  PRODUCT_REFRESH: (id: string) =>
    `/v1/products/${encodeURIComponent(id)}/refresh`,

  ADMIN_BRANDS: "/v1/admin/brands",
  ADMIN_BRAND_BY_ID: (id: string) =>
    `/v1/admin/brands/${encodeURIComponent(id)}`,
  ADMIN_CATEGORIES: "/v1/admin/categories",
  ADMIN_CATEGORY_BY_ID: (id: string) =>
    `/v1/admin/categories/${encodeURIComponent(id)}`,
  ADMIN_SPEC_DEFINITIONS: "/v1/admin/spec-definitions",
  ADMIN_SPEC_DEFINITION_BY_ID: (id: string) =>
    `/v1/admin/spec-definitions/${encodeURIComponent(id)}`,
  ADMIN_PRODUCTS: "/v1/admin/products",
  ADMIN_PRODUCT_BY_ID: (id: string) =>
    `/v1/admin/products/${encodeURIComponent(id)}`,
  ADMIN_PRODUCT_MERGE: (id: string) =>
    `/v1/admin/products/${encodeURIComponent(id)}/merge`,
  ADMIN_PRODUCT_VARIANTS: (id: string) =>
    `/v1/admin/products/${encodeURIComponent(id)}/variants`,
  ADMIN_VARIANT_BY_ID: (id: string) =>
    `/v1/admin/variants/${encodeURIComponent(id)}`,
  ADMIN_VARIANT_MERGE: (id: string) =>
    `/v1/admin/variants/${encodeURIComponent(id)}/merge`,
  ADMIN_PRODUCT_IDENTIFIERS: (id: string) =>
    `/v1/admin/products/${encodeURIComponent(id)}/identifiers`,
  ADMIN_LISTINGS: "/v1/admin/listings",
  ADMIN_LISTING_MATCH: (id: string) =>
    `/v1/admin/listings/${encodeURIComponent(id)}/match`,
  ADMIN_LISTING_REJECT: (id: string) =>
    `/v1/admin/listings/${encodeURIComponent(id)}/reject`,
  ADMIN_LISTING_BLOCK: (id: string) =>
    `/v1/admin/listings/${encodeURIComponent(id)}/block`,
  ADMIN_LISTING_UNBLOCK: (id: string) =>
    `/v1/admin/listings/${encodeURIComponent(id)}/unblock`,
  ADMIN_EVIDENCE_RETRACT: (id: string) =>
    `/v1/admin/evidence/${encodeURIComponent(id)}/retract`,
  ADMIN_SOURCES: "/v1/admin/sources",
  ADMIN_SOURCE_BY_ID: (id: string) =>
    `/v1/admin/sources/${encodeURIComponent(id)}`,
  ADMIN_SOURCE_DISABLE: (id: string) =>
    `/v1/admin/sources/${encodeURIComponent(id)}/disable`,
  ADMIN_SOURCE_RUN: (id: string) =>
    `/v1/admin/sources/${encodeURIComponent(id)}/run`,
  ADMIN_INGESTION_RUNS: "/v1/admin/ingestion-runs",
  ADMIN_AUDIT: "/v1/admin/audit",
  ADMIN_STORAGE: "/v1/admin/storage",
  COMPARE: "/v1/compare",
  OUT_REDIRECT: (listingId: string) =>
    `/v1/out/${encodeURIComponent(listingId)}`,

  RESEARCH: "/v1/research",
  RESEARCH_BY_ID: (id: string) => `/v1/research/${encodeURIComponent(id)}`,
  RESEARCH_CLARIFY: (id: string) =>
    `/v1/research/${encodeURIComponent(id)}/clarify`,
  RESEARCH_FEEDBACK: (id: string) =>
    `/v1/research/${encodeURIComponent(id)}/feedback`,
  RESEARCH_CANCEL: (id: string) =>
    `/v1/research/${encodeURIComponent(id)}/cancel`,
  RESEARCH_REPORT: (id: string) =>
    `/v1/research/${encodeURIComponent(id)}/report`,
  RESEARCH_REGENERATE: (id: string) =>
    `/v1/research/${encodeURIComponent(id)}/regenerate`,
  RESEARCH_MESSAGES: (id: string) =>
    `/v1/research/${encodeURIComponent(id)}/messages`,
  RESEARCH_MESSAGES_STREAM: (id: string) =>
    `/v1/research/${encodeURIComponent(id)}/messages/stream`,
  RESEARCH_ACTION_CONFIRM: (id: string) =>
    `/v1/research/${encodeURIComponent(id)}/actions/confirm`,
  RESEARCH_ACTION_CANCEL: (id: string) =>
    `/v1/research/${encodeURIComponent(id)}/actions/cancel`,
  RESEARCH_SHARE: (id: string) =>
    `/v1/research/${encodeURIComponent(id)}/share`,
  RESEARCH_SHARED_REPORT: (token: string) =>
    `/v1/research/share/${encodeURIComponent(token)}`,

  ME_PREFERENCES: "/v1/me/preferences",
  ME_SAVED: "/v1/me/saved",
  ME_SAVED_BY_ID: (id: string) => `/v1/me/saved/${encodeURIComponent(id)}`,
  ME_WATCHLIST: "/v1/me/watchlist",
  ME_ALERTS: "/v1/me/alerts",
  ME_ALERT_BY_ID: (id: string) => `/v1/me/alerts/${encodeURIComponent(id)}`,
  ME_ALERT_PAUSE: (id: string) =>
    `/v1/me/alerts/${encodeURIComponent(id)}/pause`,
  ME_ALERT_RESUME: (id: string) =>
    `/v1/me/alerts/${encodeURIComponent(id)}/resume`,
  ME_NOTIFICATIONS: "/v1/me/notifications",
  ME_NOTIFICATIONS_UNREAD_COUNT: "/v1/me/notifications/unread-count",
  ME_NOTIFICATIONS_READ_ALL: "/v1/me/notifications/read-all",
  ME_NOTIFICATION_READ: (id: string) =>
    `/v1/me/notifications/${encodeURIComponent(id)}/read`,
  ME_PUSH_SUBSCRIPTIONS: "/v1/me/push-subscriptions",
  ME_PUSH_SUBSCRIPTIONS_VAPID_KEY: "/v1/me/push-subscriptions/vapid-key",
  ME_PUSH_SUBSCRIPTION_BY_ID: (id: string) =>
    `/v1/me/push-subscriptions/${encodeURIComponent(id)}`,
} as const
