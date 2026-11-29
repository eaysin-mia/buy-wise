import type { Metadata } from "next"
import Link from "next/link"
import { viewPaths } from "@better-auth-ui/core"
import {
  deviceAuthorizationPlugin,
  emailOtpPlugin,
  magicLinkPlugin,
  organizationPlugin,
  twoFactorPlugin,
} from "@workspace/ui/lib/auth"
import { notFound } from "next/navigation"

import { redirectIfAuthenticated } from "@/infra/auth/session"
import { siteConfig } from "@/constants/config"
import { Auth } from "@workspace/ui/components/auth/auth"
import { FieldDescription } from "@workspace/ui/components/field"

const magicLinkPaths = magicLinkPlugin().viewPaths.auth
const emailOtpPaths = emailOtpPlugin({ signIn: true }).viewPaths.auth

const validAuthPaths = new Set([
  ...Object.values(viewPaths.auth),
  ...Object.values(magicLinkPaths),
  ...Object.values(emailOtpPaths),
  ...Object.values(twoFactorPlugin().viewPaths.auth),
  ...Object.values(organizationPlugin().viewPaths.auth),
  ...Object.values(deviceAuthorizationPlugin().viewPaths.auth),
])

const entryAuthPaths = new Set([
  viewPaths.auth.signIn,
  viewPaths.auth.signUp,
  magicLinkPaths.magicLink,
  emailOtpPaths.emailOtp,
])

const guestOnlyAuthPaths = new Set([
  ...entryAuthPaths,
  viewPaths.auth.forgotPassword,
  viewPaths.auth.resetPassword,
  viewPaths.auth.resetLinkSent,
])

function formatAuthTitle(path: string) {
  return path
    .split("-")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ")
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{
    path: string
  }>
}): Promise<Metadata> {
  const { path } = await params

  if (!validAuthPaths.has(path)) {
    return {}
  }

  return {
    title: formatAuthTitle(path),
    robots: {
      index: false,
      follow: false,
    },
  }
}

export default async function AuthPage({
  params,
  searchParams,
}: {
  params: Promise<{
    path: string
  }>
  searchParams: Promise<{
    addAccount?: string
    redirectTo?: string
  }>
}) {
  const { path } = await params

  if (!validAuthPaths.has(path)) {
    notFound()
  }

  if (guestOnlyAuthPaths.has(path)) {
    const { addAccount, redirectTo } = await searchParams
    const isAddingAccount =
      addAccount === "true" && path === viewPaths.auth.signIn

    if (!isAddingAccount) {
      await redirectIfAuthenticated(redirectTo)
    }
  }

  const isEntryView = entryAuthPaths.has(path)

  return (
    <div className="container flex flex-1 flex-col items-center justify-center gap-6 py-10">
      <Auth path={path} />
      {isEntryView && (
        <FieldDescription className="max-w-sm px-4 text-center text-balance">
          By continuing, you agree to {siteConfig.name}&apos;s{" "}
          <Link href="/terms">Terms of Service</Link> and{" "}
          <Link href="/privacy">Privacy Policy</Link>.
        </FieldDescription>
      )}
    </div>
  )
}
