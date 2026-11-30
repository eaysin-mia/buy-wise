import { Logger } from '@nestjs/common';
import { betterAuth } from 'better-auth';
import { mongodbAdapter } from 'better-auth/adapters/mongodb';
import { admin, anonymous } from 'better-auth/plugins';
import { MongoClient } from 'mongodb';
import type { ApiEnv } from '../env.js';

export const AUTH_INSTANCE = Symbol('AUTH_INSTANCE');
export const AUTH_MONGO_CLIENT = Symbol('AUTH_MONGO_CLIENT');

export function createAuthMongoClient(env: ApiEnv): MongoClient {
  return new MongoClient(env.MONGODB_URI, { maxPoolSize: 5 });
}

export function createAuthInstance(client: MongoClient, env: ApiEnv) {
  const logger = new Logger('BetterAuth');
  const db = client.db();
  const trustedOrigins = env.WEB_ORIGIN.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  return betterAuth({
    appName: 'BuyWise',
    baseURL: env.BETTER_AUTH_URL,
    secret: env.BETTER_AUTH_SECRET,
    trustedOrigins,
    database: mongodbAdapter(db, { client }),
    session: {
      cookieCache: {
        enabled: true,
        maxAge: 60 * 5,
        strategy: 'compact',
      },
    },
    account: {
      encryptOAuthTokens: true,
    },
    user: {
      deleteUser: {
        enabled: true,
      },
    },
    rateLimit: {
      enabled: true,
      window: 10,
      max: 100,
      storage: 'database',
    },
    advanced: {
      ipAddress: {
        ipAddressHeaders: ['x-forwarded-for', 'x-real-ip'],
      },
    },
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: env.NODE_ENV === 'production',
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user, url }) => {
        if (env.NODE_ENV !== 'production') {
          logger.log(`[Dev Email] Password reset for ${user.email}: ${url}`);
        }
      },
    },
    emailVerification: {
      sendVerificationEmail: async ({ user, url }) => {
        if (env.NODE_ENV !== 'production') {
          logger.log(`[Dev Email] Verification link for ${user.email}: ${url}`);
        }
      },
    },
    plugins: [admin(), anonymous()],
  });
}

export type AuthInstance = ReturnType<typeof createAuthInstance>;
