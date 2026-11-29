"use client"

import Link from "next/link"

import { UserButton, useAuth, useSession } from "@workspace/ui/components/auth"
import { Button } from "@workspace/ui/components/button"
import { Skeleton } from "@workspace/ui/components/skeleton"

export function HeaderUser() {
  const { authClient, basePaths, viewPaths, localization } = useAuth()
  const { data: session, isPending } = useSession(authClient)

  if (isPending) {
    return <Skeleton className="size-8 rounded-full" />
  }

  if (!session) {
    return (
      <Button
        variant="ghost"
        size="sm"
        nativeButton={false}
        render={<Link href={`${basePaths.auth}/${viewPaths.auth.signIn}`} />}
        className="h-8 px-2.5 text-sm! font-medium"
      >
        {localization.auth.signIn}
      </Button>
    )
  }

  return (
    <UserButton
      size="icon"
      variant="ghost"
      align="end"
      className="size-8 cursor-pointer rounded-full transition-opacity hover:opacity-80 focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none"
    />
  )
}
