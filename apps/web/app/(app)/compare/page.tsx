import type { Metadata } from "next"

import { AppContent, AppHeader } from "@/components/layout/app-header"
import { MESSAGES } from "@/constants/messages"
import { ComparePageClient } from "@/features/catalog/components/compare-page-client"
import { compareVariantsServer } from "@/features/catalog/lib/api.server"

export const metadata: Metadata = {
  title: MESSAGES.compare.title,
  description: MESSAGES.compare.subtitle,
}

export default async function ComparePage({
  searchParams,
}: {
  readonly searchParams: Promise<{ variantIds?: string }>
}) {
  const params = await searchParams
  const variantIds = (params.variantIds ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter((id) => /^[a-f0-9]{24}$/i.test(id))
    .slice(0, 3)

  const initialData =
    variantIds.length > 0
      ? await compareVariantsServer({ variantIds }).catch(() => null)
      : null

  return (
    <>
      <AppHeader title={MESSAGES.compare.title} />
      <AppContent className="flex flex-col gap-6">
        <p className="text-sm text-muted-foreground">
          {MESSAGES.compare.subtitle}
        </p>
        <ComparePageClient variantIds={variantIds} initialData={initialData} />
      </AppContent>
    </>
  )
}
