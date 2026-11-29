import "server-only"

import { z } from "zod"

const serverEnvSchema = z
  .object({
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .default("development"),
    BETTER_AUTH_SECRET: z.string().min(1).optional(),
    BETTER_AUTH_URL: z.string().url().default("http://localhost:3000"),
    BETTER_AUTH_TRUSTED_ORIGINS: z.string().optional(),
    MONGODB_URI: z
      .string()
      .min(1)
      .default("mongodb://localhost:27017/better-auth-demo"),
    OPENROUTER_API_KEY: z.string().optional(),
    AI_GATEWAY_API_KEY: z.string().optional(),
    CRON_SECRET: z.string().optional(),
    PAYMENT_WEBHOOK_SECRET: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    if (
      data.NODE_ENV === "production" &&
      (!data.BETTER_AUTH_SECRET || data.BETTER_AUTH_SECRET.length < 32)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["BETTER_AUTH_SECRET"],
        message:
          "BETTER_AUTH_SECRET must be set (at least 32 characters) in production",
      })
    }
  })
  .transform((data) => ({
    ...data,
    BETTER_AUTH_SECRET:
      data.BETTER_AUTH_SECRET ?? "dev-secret-at-least-32-characters-long",
  }))

export const env = serverEnvSchema.parse({
  NODE_ENV: process.env.NODE_ENV,
  BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET,
  BETTER_AUTH_URL: process.env.BETTER_AUTH_URL || "http://localhost:3000",
  BETTER_AUTH_TRUSTED_ORIGINS: process.env.BETTER_AUTH_TRUSTED_ORIGINS,
  MONGODB_URI:
    process.env.MONGODB_URI || "mongodb://localhost:27017/better-auth-demo",
  OPENROUTER_API_KEY: process.env.OPENROUTER_API_KEY,
  AI_GATEWAY_API_KEY: process.env.AI_GATEWAY_API_KEY,
  CRON_SECRET: process.env.CRON_SECRET,
  PAYMENT_WEBHOOK_SECRET: process.env.PAYMENT_WEBHOOK_SECRET,
})
