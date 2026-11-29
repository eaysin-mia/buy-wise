"use client"

import type {} from "@workspace/ui/lib/auth/auth-plugin"
import { QueryClientProvider } from "@tanstack/react-query"
import { AuthProvider } from "@workspace/ui/components/auth/auth-provider"
import { Toaster } from "@workspace/ui/components/sonner"
import {
  adminPlugin,
  anonymousPlugin,
  apiKeyPlugin,
  billingPlugin,
  deleteUserPlugin,
  deviceAuthorizationPlugin,
  emailOtpPlugin,
  lastLoginMethodPlugin,
  magicLinkPlugin,
  multiSessionPlugin,
  organizationPlugin,
  passkeyPlugin,
  themePlugin,
  twoFactorPlugin,
  usernamePlugin,
} from "@workspace/ui/lib/auth"
import Link from "next/link"
import { useParams, useRouter } from "next/navigation"
import { useTheme } from "next-themes"
import { type ReactNode, useMemo } from "react"

import { authClient } from "@/lib/auth-client"
import { billingAdapter } from "@/constants/billing-adapter"
import { getQueryClient } from "@/infra/cache/query-client"

const normalizeParam = (param: string | string[] | undefined) => {
  const raw = Array.isArray(param) ? param[0] : param
  if (!raw) return null
  try {
    return decodeURIComponent(raw).replace(/^@/u, "") || null
  } catch {
    return raw.replace(/^@/u, "") || null
  }
}

export function Providers({ children }: { children: ReactNode }) {
  const router = useRouter()
  const params = useParams()
  const queryClient = getQueryClient()
  const slug = normalizeParam(params?.["slug"])

  const plugins = useMemo(
    () => [
      usernamePlugin({
        usernamePrefix: "@",
        localization: { usernamePlaceholder: "username" },
      }),
      twoFactorPlugin(),
      passkeyPlugin(),
      magicLinkPlugin(),
      emailOtpPlugin({ signIn: true }),
      anonymousPlugin(),
      adminPlugin(),
      apiKeyPlugin({ organization: true }),
      billingPlugin({
        adapter: billingAdapter,
        user: true,
        organization: true,
      }),
      multiSessionPlugin(),
      lastLoginMethodPlugin(),
      deleteUserPlugin(),
      deviceAuthorizationPlugin(),
      organizationPlugin({
        slugPrefix: "@",
        slug,
        teams: true,
        dynamicAccessControl: {
          enabled: true,
          permissions: {
            organization: {
              label: "Organization",
              actions: { update: "Update", delete: "Delete" },
            },
            member: {
              label: "Members",
              actions: { create: "Invite", update: "Edit", delete: "Remove" },
            },
            invitation: {
              label: "Invitations",
              actions: { create: "Create", cancel: "Cancel" },
            },
            team: {
              label: "Teams",
              actions: { create: "Create", update: "Edit", delete: "Delete" },
            },
          },
        },
      }),
      themePlugin({ useTheme }),
    ],
    [slug]
  )

  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider
        authClient={authClient}
        Link={Link}
        redirectTo="/settings/account"
        navigate={({ to, replace }) => {
          if (replace) {
            router.replace(to)
          } else {
            router.push(to)
          }
        }}
        basePaths={{
          auth: "/auth",
          settings: "/settings",
          organization: "/organization",
          admin: "/admin",
        }}
        plugins={plugins}
      >
        {children}
        <Toaster />
      </AuthProvider>
    </QueryClientProvider>
  )
}
