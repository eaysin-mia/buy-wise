import { apiKeyClient } from "@better-auth/api-key/client"
import { passkeyClient } from "@better-auth/passkey/client"
import { createAuthClient } from "better-auth/react"
import {
  adminClient,
  anonymousClient,
  deviceAuthorizationClient,
  emailOTPClient,
  inferAdditionalFields,
  jwtClient,
  lastLoginMethodClient,
  magicLinkClient,
  multiSessionClient,
  oneTapClient,
  oneTimeTokenClient,
  organizationClient,
  twoFactorClient,
  usernameClient,
} from "better-auth/client/plugins"

import type { auth } from "./auth"

export const authClient = createAuthClient({
  plugins: [
    inferAdditionalFields<typeof auth>(),
    jwtClient(),
    apiKeyClient(),
    passkeyClient(),
    twoFactorClient(),
    organizationClient({
      teams: { enabled: true },
      dynamicAccessControl: { enabled: true },
    }),
    usernameClient(),
    magicLinkClient(),
    emailOTPClient(),
    adminClient(),
    multiSessionClient(),
    anonymousClient(),
    lastLoginMethodClient(),
    deviceAuthorizationClient(),
    oneTimeTokenClient(),
    oneTapClient({
      clientId: process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || "",
    }),
  ],
})

export const { signIn, signUp, signOut, useSession, getSession } = authClient
