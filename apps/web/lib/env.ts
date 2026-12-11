import "server-only"

import { z } from "zod"

const LOCAL_API_URL = "http://localhost:3001"
const LOCAL_SITE_URL = "http://localhost:3000"

function getDefaultSiteUrl() {
  const deploymentHost =
    process.env.VERCEL_ENV === "preview"
      ? process.env.VERCEL_URL
      : (process.env.VERCEL_PROJECT_PRODUCTION_URL ?? process.env.VERCEL_URL)

  if (deploymentHost) {
    return `https://${deploymentHost}`
  }

  if (process.env.VERCEL === "1" && process.env.NODE_ENV === "production") {
    throw new Error(
      "Set NEXT_PUBLIC_SITE_URL or enable Vercel system environment variables."
    )
  }

  return LOCAL_SITE_URL
}

const serverEnvSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  NEXT_PUBLIC_SITE_URL: z.string().url(),
  SENTRY_DSN: z.string().optional(),
})

export const env = serverEnvSchema.parse({
  NODE_ENV: process.env.NODE_ENV,
  NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL || getDefaultSiteUrl(),
  SENTRY_DSN: process.env.SENTRY_DSN,
})

export function getApiBaseUrl(): string {
  const apiUrl = process.env.API_URL
  if (!apiUrl && process.env.VERCEL === "1") {
    throw new Error("The Vercel API_URL service binding is not available.")
  }
  return z
    .string()
    .url()
    .parse(apiUrl ?? LOCAL_API_URL)
}
