import type { MetadataRoute } from "next"

import { siteConfig } from "@/constants/config"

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
    sitemap: `${siteConfig.url}/sitemap.xml`,
  }
}
