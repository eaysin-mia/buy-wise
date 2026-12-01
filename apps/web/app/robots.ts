import type { MetadataRoute } from "next"

import { env } from "@/lib/env"

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/p/*", "/search", "/alternatives/*", "/compare"],
      disallow: [
        "/admin",
        "/api",
        "/internal",
        "/research",
        "/account",
        "/watchlist",
        "/auth",
        "/settings",
      ],
    },
    sitemap: `${env.NEXT_PUBLIC_SITE_URL}/sitemap.xml`,
  }
}
