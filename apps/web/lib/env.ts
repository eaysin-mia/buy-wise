import "server-only"

import { z } from "zod"

const serverEnvSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  API_URL: z.string().url().default("http://localhost:3001"),
  NEXT_PUBLIC_SITE_URL: z.string().url().default("http://localhost:3000"),
  SENTRY_DSN: z.string().optional(),
})

export const env = serverEnvSchema.parse({
  NODE_ENV: process.env.NODE_ENV,
  API_URL: process.env.API_URL || "http://localhost:3001",
  NEXT_PUBLIC_SITE_URL:
    process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000",
  SENTRY_DSN: process.env.SENTRY_DSN,
})
