import type { Metadata } from "next"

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
    <main className="container flex flex-1 flex-col gap-6 py-8">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">
          {MESSAGES.compare.title}
        </h1>
        <p className="text-sm text-muted-foreground">
          {MESSAGES.compare.subtitle}
        </p>
      </div>
      <ComparePageClient variantIds={variantIds} initialData={initialData} />
    </main>
  )
}
