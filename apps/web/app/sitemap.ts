import type { MetadataRoute } from "next"

import { siteConfig } from "@/constants/config"

export default function sitemap(): MetadataRoute.Sitemap {
  const routes = ["", "/terms", "/privacy"]

  return routes.map((route) => ({
    url: `${siteConfig.url}${route}`,
    lastModified: new Date(),
    changeFrequency: "weekly",
    priority: route === "" ? 1 : 0.5,
  }))
}
