import type { MetadataRoute } from "next"

import { siteConfig } from "@/constants/config"

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/auth/", "/admin/", "/settings/", "/api/"],
    },
    sitemap: `${siteConfig.url}/sitemap.xml`,
  }
}
