"use client"

import Link from "next/link"
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/alert"
import { Button } from "@workspace/ui/components/button"
import { LockIcon } from "lucide-react"

import { APP_ROUTES } from "@/constants/app-routes"

export interface GuestUpgradePromptProps {
  readonly redirectTo: string
  readonly className?: string
}

export function GuestUpgradePrompt({
  redirectTo,
  className,
}: GuestUpgradePromptProps) {
  const qs = `?redirectTo=${encodeURIComponent(redirectTo)}`

  return (
    <Alert className={className}>
      <LockIcon />
      <AlertTitle>Sign in to start another research</AlertTitle>
      <AlertDescription className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <span>
          Guests get 1 free research session. Sign in or create a free account
          to continue—your previous report stays saved.
        </span>
        <div className="flex shrink-0 items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            nativeButton={false}
            render={<Link href={`${APP_ROUTES.SIGN_IN}${qs}`} />}
          >
            Sign in
          </Button>
          <Button
            size="sm"
            nativeButton={false}
            render={<Link href={`${APP_ROUTES.SIGN_UP}${qs}`} />}
          >
            Create account
          </Button>
        </div>
      </AlertDescription>
    </Alert>
  )
}
