import type { Metadata } from "next"
import Link from "next/link"
import { viewPaths } from "@better-auth-ui/core"
import { notFound } from "next/navigation"

import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/alert"
import { Auth } from "@workspace/ui/components/auth/auth"
import { FieldDescription } from "@workspace/ui/components/field"
import { BookmarkCheckIcon } from "lucide-react"
import { APP_ROUTES } from "@/constants/app-routes"
import { siteConfig } from "@/constants/config"
import {
  getCurrentSession,
  redirectIfAuthenticated,
} from "@/features/auth/session"

const validAuthPaths = new Set<string>(Object.values(viewPaths.auth))

const entryAuthPaths = new Set<string>([
  viewPaths.auth.signIn,
  viewPaths.auth.signUp,
])

const guestOnlyAuthPaths = new Set<string>([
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
  const session = isEntryView ? await getCurrentSession() : null
  const isAnonymousGuest = Boolean(session?.user.isAnonymous)

  return (
    <div className="container flex flex-1 flex-col items-center justify-center gap-6 py-10">
      {isEntryView && isAnonymousGuest ? (
        <Alert className="max-w-sm">
          <BookmarkCheckIcon />
          <AlertTitle>Save your research</AlertTitle>
          <AlertDescription>
            Your previous guest research session will be saved to your account
            when you sign in or create an account.
          </AlertDescription>
        </Alert>
      ) : null}
      <Auth path={path} />
      {isEntryView && (
        <FieldDescription className="max-w-sm px-4 text-center text-balance">
          By continuing, you agree to {siteConfig.name}&apos;s{" "}
          <Link href={APP_ROUTES.TERMS}>Terms of Service</Link> and{" "}
          <Link href={APP_ROUTES.PRIVACY}>Privacy Policy</Link>.
        </FieldDescription>
      )}
    </div>
  )
}
