import { SearchProviderSchema } from '@buywise/dtos';
import { z } from 'zod';

export const apiEnvSchema = z
  .object({
    NODE_ENV: z
      .enum(['development', 'test', 'production'])
      .default('development'),
    PORT: z.coerce.number().int().positive().default(3001),
    MONGODB_URI: z.string().min(1).default('mongodb://localhost:27017/buywise'),
    BETTER_AUTH_SECRET: z.string().min(1).optional(),
    BETTER_AUTH_URL: z.string().url().default('http://localhost:3000'),
    WEB_ORIGIN: z.string().default('http://localhost:3000'),
    INTERNAL_JOB_SECRET: z.string().optional(),
    GEMINI_API_KEY: z.string().optional(),
    FALLBACK_LLM_API_KEY: z.string().optional(),
    FALLBACK_LLM_BASE_URL: z
      .string()
      .url()
      .default('https://api.groq.com/openai/v1'),
    FALLBACK_LLM_MODEL: z.string().default('llama-3.3-70b-versatile'),
    SEARCH_PROVIDER: SearchProviderSchema.default('TAVILY'),
    TAVILY_API_KEY: z.string().optional(),
    BREVO_API_KEY: z.string().optional(),
    SENTRY_DSN: z.string().optional(),
    OBSERVE_APP_KEY: z.string().optional(),
    OBSERVE_APP_SECRET: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    if (
      data.NODE_ENV === 'production' &&
      (!data.BETTER_AUTH_SECRET || data.BETTER_AUTH_SECRET.length < 32)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['BETTER_AUTH_SECRET'],
        message:
          'BETTER_AUTH_SECRET must be at least 32 characters in production',
      });
    }
  })
  .transform((data) => ({
    ...data,
    BETTER_AUTH_SECRET:
      data.BETTER_AUTH_SECRET ?? 'dev-secret-at-least-32-characters-long',
  }));

export type ApiEnv = z.infer<typeof apiEnvSchema>;

export function validateEnv(config: Record<string, unknown>): ApiEnv {
  return apiEnvSchema.parse(config);
}

export function loadProcessEnv(): ApiEnv {
  return validateEnv(process.env);
}

export function isProductionProcessEnv(): boolean {
  return process.env.NODE_ENV === 'production';
}
