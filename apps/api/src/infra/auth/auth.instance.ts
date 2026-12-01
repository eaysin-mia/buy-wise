import { Logger } from '@nestjs/common';
import { betterAuth } from 'better-auth';
import { mongodbAdapter } from 'better-auth/adapters/mongodb';
import { admin } from 'better-auth/plugins/admin';
import { adminAc, userAc } from 'better-auth/plugins/admin/access';
import { anonymous } from 'better-auth/plugins/anonymous';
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
  const isProduction = env.NODE_ENV === 'production';

  return betterAuth({
    appName: 'BuyWise',
    baseURL: env.BETTER_AUTH_URL,
    secret: env.BETTER_AUTH_SECRET,
    trustedOrigins,
    database: mongodbAdapter(db, { client }),
    session: {
      expiresIn: 60 * 60 * 24 * 7,
      updateAge: 60 * 60 * 24,
      cookieCache: {
        enabled: true,
        maxAge: 60,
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
      enabled: env.NODE_ENV !== 'test',
      window: 10,
      max: 100,
      storage: 'database',
      customRules: {
        '/sign-in/email': { window: 60, max: 5 },
        '/sign-up/email': { window: 60, max: 3 },
        '/request-password-reset': { window: 60, max: 3 },
      },
    },
    advanced: {
      useSecureCookies: isProduction,
      ipAddress: {
        ipAddressHeaders: ['x-forwarded-for', 'x-real-ip'],
        ipv6Subnet: 64,
      },
    },
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      maxPasswordLength: 128,
      requireEmailVerification: isProduction,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user, url }) => {
        if (!isProduction) {
          logger.log(`[Dev Email] Password reset for ${user.email}: ${url}`);
          return;
        }
        logger.warn(
          `Password reset email requested for ${user.email} before production mail transport is wired`,
        );
      },
    },
    emailVerification: {
      sendOnSignUp: true,
      sendOnSignIn: true,
      autoSignInAfterVerification: true,
      sendVerificationEmail: async ({ user, url }) => {
        if (!isProduction) {
          logger.log(`[Dev Email] Verification link for ${user.email}: ${url}`);
          return;
        }
        logger.warn(
          `Verification email requested for ${user.email} before production mail transport is wired`,
        );
      },
    },
    plugins: [
      admin({
        defaultRole: 'user',
        adminRoles: ['admin'],
        roles: {
          user: userAc,
          editor: userAc,
          admin: adminAc,
        },
      }),
      anonymous({
        emailDomainName: 'anonymous.buywise.invalid',
      }),
    ],
  });
}

export type AuthInstance = ReturnType<typeof createAuthInstance>;
