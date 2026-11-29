import { apiKey } from "@better-auth/api-key"
import { passkey } from "@better-auth/passkey"
import { betterAuth } from "better-auth"
import { mongodbAdapter } from "better-auth/adapters/mongodb"
import {
  admin,
  anonymous,
  bearer,
  deviceAuthorization,
  emailOTP,
  haveIBeenPwned,
  jwt,
  lastLoginMethod,
  magicLink,
  multiSession,
  oneTap,
  oneTimeToken,
  openAPI,
  organization,
  twoFactor,
  username,
} from "better-auth/plugins"
import { getDb } from "@/infra/db/mongo-client"
import { env } from "@/infra/env"

export const auth = betterAuth({
  appName: "Better Auth Showcase",
  baseURL: env.BETTER_AUTH_URL,
  secret: env.BETTER_AUTH_SECRET,
  trustedOrigins: env.BETTER_AUTH_TRUSTED_ORIGINS?.split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
  database: mongodbAdapter(getDb()),
  session: {
    cookieCache: {
      enabled: true,
      maxAge: 60 * 5,
      strategy: "compact",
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
    storage: "database",
  },
  advanced: {
    ipAddress: {
      ipAddressHeaders: ["x-forwarded-for", "x-real-ip"],
    },
  },
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: false,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, url }) => {
      console.log(
        `[Demo Email] Password reset requested for ${user.email}: ${url}`
      )
    },
  },
  emailVerification: {
    sendVerificationEmail: async ({ user, url }) => {
      console.log(
        `[Demo Email] Email verification link for ${user.email}: ${url}`
      )
    },
  },
  socialProviders: {
    github: {
      clientId: process.env.GITHUB_CLIENT_ID || "",
      clientSecret: process.env.GITHUB_CLIENT_SECRET || "",
      enabled: !!process.env.GITHUB_CLIENT_ID,
    },
    google: {
      clientId: process.env.GOOGLE_CLIENT_ID || "",
      clientSecret: process.env.GOOGLE_CLIENT_SECRET || "",
      enabled: !!process.env.GOOGLE_CLIENT_ID,
    },
  },
  plugins: [
    bearer(),
    openAPI(),
    jwt(),
    passkey(),
    apiKey([
      { configId: "default", references: "user" },
      { configId: "organization", references: "organization" },
    ]),
    twoFactor({
      issuer: "Better Auth Demo",
      otpOptions: {
        sendOTP: async ({ user, otp }) => {
          console.log(`[Demo 2FA OTP] Code for ${user.email}: ${otp}`)
        },
      },
    }),
    organization({
      allowUserToCreateOrganization: true,
      organizationLimit: 10,
      membershipLimit: 100,
      invitationExpiresIn: 60 * 60 * 24 * 7, // 7 days
      teams: {
        enabled: true,
      },
      dynamicAccessControl: {
        enabled: true,
      },
      sendInvitationEmail: async ({
        email,
        organization,
        inviter,
        invitation,
      }) => {
        console.log(
          `[Demo Email] ${inviter.user.name} invited ${email} to join ${organization.name} (inviteId: ${invitation.id})`
        )
      },
    }),
    username(),
    magicLink({
      sendMagicLink: async ({ email, url }) => {
        console.log(`[Demo Email] Magic link sent to ${email}: ${url}`)
      },
    }),
    emailOTP({
      sendVerificationOTP: async ({ email, otp, type }) => {
        console.log(`[Demo Email] OTP code (${type}) for ${email}: ${otp}`)
      },
    }),
    admin(),
    multiSession({
      maximumSessions: 5,
    }),
    anonymous(),
    deviceAuthorization(),
    lastLoginMethod(),
    haveIBeenPwned(),
    oneTimeToken(),
    oneTap(),
  ],
})

export type Session = typeof auth.$Infer.Session
