"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import type { CompareResponseDto } from "@buywise/dtos/catalog"
import { Button } from "@workspace/ui/components/button"

import { ComparisonGrid } from "@/features/catalog/components/comparison-grid"
import { EmptyState, ErrorState } from "@/components/state-feedback"
import { APP_ROUTES } from "@/constants/app-routes"
import { MESSAGES } from "@/constants/messages"
import { useCompareVariants } from "@/features/catalog/hooks/queries"

export interface ComparePageClientProps {
  readonly variantIds: readonly string[]
  readonly initialData: CompareResponseDto | null
}

export function ComparePageClient({
  variantIds,
  initialData,
}: ComparePageClientProps) {
  const router = useRouter()
  const query = useCompareVariants({ variantIds })
  const data = query.data ?? initialData

  if (variantIds.length === 0) {
    return (
      <EmptyState
        title={MESSAGES.compare.emptyTitle}
        description={MESSAGES.compare.emptyDescription}
        action={
          <Button
            render={<Link href={APP_ROUTES.SEARCH} />}
            nativeButton={false}
          >
            Browse Products
          </Button>
        }
      />
    )
  }

  if (query.error && !data) {
    return (
      <ErrorState error={query.error} onRetry={() => void query.refetch()} />
    )
  }

  if (!data || data.items.length === 0) {
    return (
      <EmptyState
        title={MESSAGES.compare.emptyTitle}
        description={MESSAGES.compare.emptyDescription}
      />
    )
  }

  return (
    <ComparisonGrid
      data={data}
      onRemoveVariant={(removedId) => {
        const remaining = variantIds.filter((id) => id !== removedId)
        const qs =
          remaining.length > 0
            ? `?variantIds=${encodeURIComponent(remaining.join(","))}`
            : ""
        router.replace(`${APP_ROUTES.COMPARE}${qs}`)
      }}
    />
  )
}
