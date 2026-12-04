"use client"

import type {} from "@workspace/ui/lib/auth/auth-plugin"
import { QueryClientProvider } from "@tanstack/react-query"
import { AuthProvider } from "@workspace/ui/components/auth/auth-provider"
import { Toaster } from "@workspace/ui/components/sonner"
import {
  adminPlugin,
  anonymousPlugin,
  deleteUserPlugin,
  themePlugin,
} from "@workspace/ui/lib/auth"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useTheme } from "next-themes"
import { type ReactNode, useMemo } from "react"

import { APP_ROUTES } from "@/constants/app-routes"
import { authClient } from "@/lib/auth-client"
import { getQueryClient } from "@/lib/query-client"

export function Providers({ children }: { children: ReactNode }) {
  const router = useRouter()
  const queryClient = getQueryClient()

  const plugins = useMemo(
    () => [
      anonymousPlugin(),
      adminPlugin(),
      deleteUserPlugin(),
      themePlugin({ useTheme }),
    ],
    []
  )

  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider
        authClient={authClient}
        Link={Link}
        redirectTo={APP_ROUTES.ACCOUNT}
        navigate={({ to, replace }) => {
          if (replace) {
            router.replace(to)
          } else {
            router.push(to)
          }
        }}
        basePaths={{
          auth: APP_ROUTES.AUTH,
          settings: APP_ROUTES.SETTINGS,
          admin: APP_ROUTES.ADMIN,
        }}
        emailAndPassword={{
          enabled: true,
          forgotPassword: true,
          minPasswordLength: 8,
          maxPasswordLength: 128,
          rememberMe: true,
          strengthMeter: true,
        }}
        plugins={plugins}
      >
        {children}
        <Toaster />
      </AuthProvider>
    </QueryClientProvider>
  )
}
