import type { MetadataRoute } from "next"

import { env } from "@/lib/env"

export default function sitemap(): MetadataRoute.Sitemap {
  const routes = ["", "/terms", "/privacy"]

  return routes.map((route) => ({
    url: `${env.NEXT_PUBLIC_SITE_URL}${route}`,
    lastModified: new Date(),
    changeFrequency: "weekly",
    priority: route === "" ? 1 : 0.5,
  }))
}
