import { Logger } from '@nestjs/common';
import { betterAuth } from 'better-auth';
import { mongodbAdapter } from 'better-auth/adapters/mongodb';
import { admin } from 'better-auth/plugins/admin';
import { adminAc, userAc } from 'better-auth/plugins/admin/access';
import { anonymous } from 'better-auth/plugins/anonymous';
import type { MongoClient } from 'mongodb';
import type { EmailPort } from '../email/email.port.js';
import type { AuthEmailTemplateOutput } from '../email/templates/auth-email.layout.js';
import { buildChangeEmailConfirmationEmail } from '../email/templates/change-email.template.js';
import { buildDeleteAccountVerificationEmail } from '../email/templates/delete-account.template.js';
import { buildResetPasswordEmail } from '../email/templates/reset-password.template.js';
import { buildVerificationEmail } from '../email/templates/verify-email.template.js';
import type { ApiEnv } from '../env.js';
import type { AuthAccountLinkRegistry } from './auth-link-registry.js';

export const AUTH_INSTANCE = Symbol('AUTH_INSTANCE');

function dispatchAuthEmail(
  emailPort: EmailPort | undefined,
  logger: Logger,
  input: {
    readonly toEmail: string;
    readonly toName?: string;
    readonly idempotencyKey: string;
    readonly template: AuthEmailTemplateOutput;
  },
): void {
  if (!emailPort) {
    logger.warn(
      `EmailPort not wired; skipping auth email "${input.template.subject}" to ${input.toEmail}`,
    );
    return;
  }
  void emailPort
    .send({
      toEmail: input.toEmail,
      toName: input.toName,
      subject: input.template.subject,
      textContent: input.template.textContent,
      htmlContent: input.template.htmlContent,
      idempotencyKey: input.idempotencyKey,
    })
    .then((result) => {
      if (!result.sent) {
        logger.warn(
          `Auth email "${input.template.subject}" failed for ${input.toEmail}: ${result.error ?? 'unknown error'}`,
        );
      }
    })
    .catch((err: unknown) => {
      logger.warn(
        `Auth email "${input.template.subject}" threw for ${input.toEmail}: ${err instanceof Error ? err.message : String(err)}`,
      );
    });
}

export function createAuthInstance(
  client: MongoClient,
  env: ApiEnv,
  emailPort?: EmailPort,
  linkRegistry?: AuthAccountLinkRegistry,
) {
  const logger = new Logger('BetterAuth');
  const db = client.db();
  const trustedOrigins = env.WEB_ORIGIN.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  const isProduction = env.NODE_ENV === 'production';
  const googleProviderConfiguration =
    env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
      ? {
          socialProviders: {
            google: {
              clientId: env.GOOGLE_CLIENT_ID,
              clientSecret: env.GOOGLE_CLIENT_SECRET,
            },
          },
        }
      : {};

  return betterAuth({
    ...googleProviderConfiguration,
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
      accountLinking: {
        enabled: true,
        requireLocalEmailVerified: true,
      },
    },
    user: {
      deleteUser: {
        enabled: true,
        sendDeleteAccountVerification: async ({ user, url, token }) => {
          dispatchAuthEmail(emailPort, logger, {
            toEmail: user.email,
            toName: user.name,
            idempotencyKey: `delete-user:${user.id}:${token.slice(0, 12)}`,
            template: buildDeleteAccountVerificationEmail({
              email: user.email,
              url,
            }),
          });
        },
      },
      changeEmail: {
        enabled: true,
        sendChangeEmailConfirmation: async ({ user, newEmail, url, token }) => {
          dispatchAuthEmail(emailPort, logger, {
            toEmail: user.email,
            toName: user.name,
            idempotencyKey: `change-email:${user.id}:${token.slice(0, 12)}`,
            template: buildChangeEmailConfirmationEmail({
              currentEmail: user.email,
              newEmail,
              url,
            }),
          });
        },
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
      database: {
        joins: true,
      },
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
      sendResetPassword: async ({ user, url, token }) => {
        dispatchAuthEmail(emailPort, logger, {
          toEmail: user.email,
          toName: user.name,
          idempotencyKey: `reset-password:${user.id}:${token.slice(0, 12)}`,
          template: buildResetPasswordEmail({ email: user.email, url }),
        });
      },
    },
    emailVerification: {
      sendOnSignUp: true,
      sendOnSignIn: true,
      autoSignInAfterVerification: true,
      sendVerificationEmail: async ({ user, url, token }) => {
        dispatchAuthEmail(emailPort, logger, {
          toEmail: user.email,
          toName: user.name,
          idempotencyKey: `verify-email:${user.id}:${token.slice(0, 12)}`,
          template: buildVerificationEmail({ email: user.email, url }),
        });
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
        onLinkAccount: async ({ anonymousUser, newUser }) => {
          if (linkRegistry) {
            await linkRegistry.notifyLinked({
              anonymousUserId: anonymousUser.user.id,
              newUserId: newUser.user.id,
            });
          }
        },
      }),
    ],
  });
}

export type AuthInstance = ReturnType<typeof createAuthInstance>;
