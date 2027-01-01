import type { ConfigService } from '@nestjs/config';
import { SearchProviderSchema } from '@buywise/dtos';
import { z } from 'zod';

function isLocalMongoUri(uri: string): boolean {
  try {
    const hostname = new URL(uri).hostname.toLowerCase();
    return (
      hostname === 'localhost' ||
      hostname === '127.0.0.1' ||
      hostname === '[::1]' ||
      hostname === '::1'
    );
  } catch {
    return false;
  }
}

function isLocalHttpOrigin(origin: string): boolean {
  try {
    const hostname = new URL(origin).hostname.toLowerCase();
    return hostname === 'localhost' || hostname === '127.0.0.1';
  } catch {
    return true;
  }
}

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
    GOOGLE_CLIENT_ID: z.string().min(1).optional(),
    GOOGLE_CLIENT_SECRET: z.string().min(1).optional(),
    INTERNAL_JOB_SECRET: z.string().optional(),
    LLM_PRIMARY_PROVIDER: z.enum(['GEMINI', 'OPENROUTER']).default('GEMINI'),
    LLM_FALLBACK_PROVIDER: z
      .enum(['OPENROUTER', 'OPENAI_COMPATIBLE'])
      .default('OPENROUTER'),
    GEMINI_API_KEY: z.string().optional(),
    OPENROUTER_API_KEY: z.string().optional(),
    OPENROUTER_MODEL: z.string().default('nvidia/nemotron-3.5-super-vl:free'),
    FALLBACK_LLM_API_KEY: z.string().optional(),
    FALLBACK_LLM_BASE_URL: z
      .string()
      .url()
      .default('https://api.groq.com/openai/v1'),
    FALLBACK_LLM_MODEL: z.string().default('llama-3.3-70b-versatile'),
    SEARCH_PROVIDER: SearchProviderSchema.default('TAVILY'),
    TAVILY_API_KEY: z.string().optional(),
    EMAIL_PROVIDER: z.enum(['RESEND', 'BREVO']).default('RESEND'),
    EMAIL_FROM: z.string().min(1).default('BuyWise <noreply@buywise.local>'),
    RESEND_API_KEY: z.string().optional(),
    BREVO_API_KEY: z.string().optional(),
    PUSH_PROVIDER: z.enum(['VAPID']).default('VAPID'),
    VAPID_PUBLIC_KEY: z.string().optional(),
    VAPID_PRIVATE_KEY: z.string().optional(),
    VAPID_SUBJECT: z.string().optional(),
    SENTRY_DSN: z.string().optional(),
    OBSERVE_APP_KEY: z.string().optional(),
    OBSERVE_APP_SECRET: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    const hasGoogleClientId = Boolean(data.GOOGLE_CLIENT_ID);
    const hasGoogleClientSecret = Boolean(data.GOOGLE_CLIENT_SECRET);
    if (hasGoogleClientId !== hasGoogleClientSecret) {
      ctx.addIssue({
        code: 'custom',
        path: [
          hasGoogleClientId ? 'GOOGLE_CLIENT_SECRET' : 'GOOGLE_CLIENT_ID',
        ],
        message:
          'GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET must be configured together',
      });
    } else if (data.NODE_ENV !== 'test' && !hasGoogleClientId) {
      ctx.addIssue({
        code: 'custom',
        path: ['GOOGLE_CLIENT_ID'],
        message:
          'Google OAuth credentials are required outside the test environment',
      });
    }
    if (
      data.NODE_ENV === 'production' &&
      (!data.BETTER_AUTH_SECRET || data.BETTER_AUTH_SECRET.length < 32)
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['BETTER_AUTH_SECRET'],
        message:
          'BETTER_AUTH_SECRET must be at least 32 characters in production',
      });
    }
    if (
      data.NODE_ENV === 'production' &&
      (!data.INTERNAL_JOB_SECRET || data.INTERNAL_JOB_SECRET.length < 32)
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['INTERNAL_JOB_SECRET'],
        message:
          'INTERNAL_JOB_SECRET must be at least 32 characters in production',
      });
    }
    if (data.NODE_ENV === 'production' && isLocalMongoUri(data.MONGODB_URI)) {
      ctx.addIssue({
        code: 'custom',
        path: ['MONGODB_URI'],
        message: 'MONGODB_URI must point to a remote database in production',
      });
    }
    if (
      data.NODE_ENV === 'production' &&
      (isLocalHttpOrigin(data.BETTER_AUTH_URL) ||
        isLocalHttpOrigin(data.WEB_ORIGIN))
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['BETTER_AUTH_URL', 'WEB_ORIGIN'],
        message:
          'BETTER_AUTH_URL and WEB_ORIGIN must use public HTTPS origins in production',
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
  const deploymentHost =
    config.VERCEL_ENV === 'preview'
      ? config.VERCEL_URL
      : (config.VERCEL_PROJECT_PRODUCTION_URL ?? config.VERCEL_URL);
  const deploymentOrigin =
    typeof deploymentHost === 'string'
      ? `https://${deploymentHost}`
      : undefined;
  const env = apiEnvSchema.parse({
    ...config,
    BETTER_AUTH_URL: config.BETTER_AUTH_URL ?? deploymentOrigin,
    WEB_ORIGIN: config.WEB_ORIGIN ?? deploymentOrigin,
  });

  if (
    env.NODE_ENV === 'production' &&
    config.VERCEL === '1' &&
    (env.BETTER_AUTH_URL.includes('localhost') ||
      env.WEB_ORIGIN.includes('localhost'))
  ) {
    throw new Error(
      'Configure BETTER_AUTH_URL and WEB_ORIGIN, or enable Vercel system environment variables.',
    );
  }

  return env;
}

export function loadProcessEnv(): ApiEnv {
  return validateEnv(process.env);
}

export function isProductionProcessEnv(): boolean {
  return process.env.NODE_ENV === 'production';
}

export function apiEnvFromConfig(config: ConfigService<ApiEnv, true>): ApiEnv {
  return {
    NODE_ENV: config.get('NODE_ENV', { infer: true }),
    PORT: config.get('PORT', { infer: true }),
    MONGODB_URI: config.get('MONGODB_URI', { infer: true }),
    BETTER_AUTH_SECRET: config.get('BETTER_AUTH_SECRET', { infer: true }),
    BETTER_AUTH_URL: config.get('BETTER_AUTH_URL', { infer: true }),
    WEB_ORIGIN: config.get('WEB_ORIGIN', { infer: true }),
    GOOGLE_CLIENT_ID: config.get('GOOGLE_CLIENT_ID', { infer: true }),
    GOOGLE_CLIENT_SECRET: config.get('GOOGLE_CLIENT_SECRET', { infer: true }),
    INTERNAL_JOB_SECRET: config.get('INTERNAL_JOB_SECRET', { infer: true }),
    LLM_PRIMARY_PROVIDER: config.get('LLM_PRIMARY_PROVIDER', { infer: true }),
    LLM_FALLBACK_PROVIDER: config.get('LLM_FALLBACK_PROVIDER', { infer: true }),
    GEMINI_API_KEY: config.get('GEMINI_API_KEY', { infer: true }),
    OPENROUTER_API_KEY: config.get('OPENROUTER_API_KEY', { infer: true }),
    OPENROUTER_MODEL: config.get('OPENROUTER_MODEL', { infer: true }),
    FALLBACK_LLM_API_KEY: config.get('FALLBACK_LLM_API_KEY', { infer: true }),
    FALLBACK_LLM_BASE_URL: config.get('FALLBACK_LLM_BASE_URL', { infer: true }),
    FALLBACK_LLM_MODEL: config.get('FALLBACK_LLM_MODEL', { infer: true }),
    SEARCH_PROVIDER: config.get('SEARCH_PROVIDER', { infer: true }),
    TAVILY_API_KEY: config.get('TAVILY_API_KEY', { infer: true }),
    EMAIL_PROVIDER: config.get('EMAIL_PROVIDER', { infer: true }),
    EMAIL_FROM: config.get('EMAIL_FROM', { infer: true }),
    RESEND_API_KEY: config.get('RESEND_API_KEY', { infer: true }),
    BREVO_API_KEY: config.get('BREVO_API_KEY', { infer: true }),
    PUSH_PROVIDER: config.get('PUSH_PROVIDER', { infer: true }),
    VAPID_PUBLIC_KEY: config.get('VAPID_PUBLIC_KEY', { infer: true }),
    VAPID_PRIVATE_KEY: config.get('VAPID_PRIVATE_KEY', { infer: true }),
    VAPID_SUBJECT: config.get('VAPID_SUBJECT', { infer: true }),
    SENTRY_DSN: config.get('SENTRY_DSN', { infer: true }),
    OBSERVE_APP_KEY: config.get('OBSERVE_APP_KEY', { infer: true }),
    OBSERVE_APP_SECRET: config.get('OBSERVE_APP_SECRET', { infer: true }),
  };
}
