import { createAuthClient } from "better-auth/react"
import { adminClient, anonymousClient } from "better-auth/client/plugins"
import { adminAc, userAc } from "better-auth/plugins/admin/access"

export const authClient = createAuthClient({
  plugins: [
    adminClient({
      roles: {
        user: userAc,
        editor: userAc,
        admin: adminAc,
      },
    }),
    anonymousClient(),
  ],
})

export const { signIn, signUp, signOut, useSession, getSession } = authClient
