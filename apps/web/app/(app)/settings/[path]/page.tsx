import { viewPaths } from "@better-auth-ui/core"
import { notFound } from "next/navigation"

import { Settings } from "@workspace/ui/components/auth/settings/settings"
import { AppContent, AppHeader } from "@/app/(app)/_components/app-header"
import { requirePageSession } from "@/features/auth/session"

const validSettingsPaths = new Set<string>(Object.values(viewPaths.settings))

export default async function SettingsPage({
  params,
}: {
  params: Promise<{ path: string }>
}) {
  const { path } = await params

  if (!validSettingsPaths.has(path)) {
    notFound()
  }

  await requirePageSession(`/settings/${path}`)

  return (
    <>
      <AppHeader title="Settings" />
      <AppContent>
        <div className="mx-auto w-full max-w-5xl">
          <Settings path={path} />
        </div>
      </AppContent>
    </>
  )
}
