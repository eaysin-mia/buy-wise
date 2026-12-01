"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import {
  Card,
  CardAction,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card"
import { Skeleton } from "@workspace/ui/components/skeleton"
import { Trash2Icon } from "lucide-react"

import { EmptyState, ErrorState } from "@/components/state-feedback"
import { APP_ROUTES } from "@/constants/app-routes"
import { MESSAGES } from "@/constants/messages"
import { ResearchComposer } from "@/features/research/components/research-composer"
import {
  useDeleteResearch,
  useStartResearch,
} from "@/features/research/hooks/mutations"
import { useResearchHistory } from "@/features/research/hooks/queries"
import { createResearchIdempotencyKey } from "@/features/research/utils/research.utils"
import { authClient } from "@/lib/auth-client"

export function ResearchHistoryClient() {
  const router = useRouter()
  const historyQuery = useResearchHistory({ limit: 20 })
  const startMutation = useStartResearch()
  const deleteMutation = useDeleteResearch()

  return (
    <div className="flex flex-col gap-6">
      <ResearchComposer
        isPending={startMutation.isPending}
        onSubmit={async (payload) => {
          const session = await authClient.getSession()
          if (!session.data) {
            await authClient.signIn.anonymous()
          }
          const created = await startMutation.mutateAsync({
            input: {
              rawInput: payload.rawInput,
              inputType: payload.inputType,
              mode:
                payload.inputType === "NATURAL_LANGUAGE"
                  ? "REQUIREMENTS"
                  : "PRODUCT",
              country: "BD",
              currency: "BDT",
              productIds: payload.productIds,
              variantIds: payload.variantIds,
            },
            idempotencyKey: createResearchIdempotencyKey(),
          })
          router.push(APP_ROUTES.RESEARCH_SESSION(created.id))
        }}
      />

      {startMutation.error ? <ErrorState error={startMutation.error} /> : null}

      {historyQuery.isLoading ? (
        <div className="flex flex-col gap-3">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      ) : historyQuery.error ? (
        <ErrorState
          error={historyQuery.error}
          onRetry={() => void historyQuery.refetch()}
        />
      ) : (historyQuery.data?.items.length ?? 0) === 0 ? (
        <EmptyState
          title={MESSAGES.research.historyEmptyTitle}
          description={MESSAGES.research.historyEmptyDescription}
        />
      ) : (
        <div className="flex flex-col gap-3">
          {historyQuery.data?.items.map((item) => (
            <Card key={item.id}>
              <CardHeader>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline">{item.status}</Badge>
                  <Badge variant="secondary">{item.mode}</Badge>
                </div>
                <CardTitle className="text-base">
                  <Link
                    href={APP_ROUTES.RESEARCH_SESSION(item.id)}
                    className="hover:underline"
                  >
                    {item.rawInput}
                  </Link>
                </CardTitle>
                <CardDescription>
                  Created {new Date(item.createdAt).toLocaleString()}
                </CardDescription>
                <CardAction>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-11"
                    aria-label="Delete research session"
                    disabled={deleteMutation.isPending}
                    onClick={() => deleteMutation.mutate(item.id)}
                  >
                    <Trash2Icon aria-hidden="true" />
                  </Button>
                </CardAction>
              </CardHeader>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
