import { organizationPlugin } from "@better-auth-ui/core/plugins/organization"
import { notFound } from "next/navigation"

import { Organization } from "@workspace/ui/components/auth/organization/organization"
import { AppContent, AppHeader } from "@/app/(app)/_components/app-header"
import { requirePageSession } from "@/infra/auth/session"

const validOrganizationPaths = new Set([
  ...Object.values(organizationPlugin().viewPaths.organization),
  "billing",
])

export default async function OrganizationSlugPage({
  params,
}: {
  params: Promise<{ slug: string; path: string }>
}) {
  const { slug, path } = await params

  if (!validOrganizationPaths.has(path)) {
    notFound()
  }

  await requirePageSession(`/organization/${slug}/${path}`)

  return (
    <>
      <AppHeader title="Organization" />
      <AppContent>
        <div className="mx-auto w-full max-w-5xl">
          <Organization path={path} />
        </div>
      </AppContent>
    </>
  )
}
