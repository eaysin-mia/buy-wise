"use client"

import Link from "next/link"
import type { ResearchMode } from "@buywise/dtos/research"
import { useRouter } from "next/navigation"
import { Button } from "@workspace/ui/components/button"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@workspace/ui/components/empty"
import { MessageCircleDashedIcon, PlusIcon } from "lucide-react"

import { AppHeader } from "@/components/layout/app-header"
import { ErrorState } from "@/components/state-feedback"
import { APP_ROUTES } from "@/constants/app-routes"
import {
  detectQueryInputType,
  ResearchComposer,
} from "@/features/research/components/research-composer"
import { ResearchSuggestions } from "@/features/research/components/research-suggestions"
import { SessionSwitcher } from "@/features/research/components/session-switcher"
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

  const startResearchSession = async (payload: {
    readonly rawInput: string
    readonly mode?: ResearchMode
    readonly productIds?: string[]
    readonly variantIds?: string[]
  }) => {
    const inputType = detectQueryInputType(payload.rawInput)
    const isCompareQuery = /\b(vs\.?|versus|compare)\b/i.test(payload.rawInput)
    const session = await authClient.getSession()
    if (!session.data) {
      await authClient.signIn.anonymous()
    }
    startMutation.mutate(
      {
        input: {
          rawInput: payload.rawInput,
          inputType,
          mode:
            payload.mode ??
            (isCompareQuery
              ? "COMPARE"
              : inputType === "NATURAL_LANGUAGE"
                ? "REQUIREMENTS"
                : "PRODUCT"),
          country: "BD",
          currency: "BDT",
          productIds: payload.productIds ?? [],
          variantIds: payload.variantIds ?? [],
        },
        idempotencyKey: createResearchIdempotencyKey(),
      },
      {
        onSuccess: (created) => {
          router.push(APP_ROUTES.RESEARCH_SESSION(created.id))
        },
      }
    )
  }

  return (
    <div className="relative mx-auto flex size-full min-h-0 flex-1 flex-col overflow-hidden bg-background">
      <AppHeader
        title={
          <SessionSwitcher
            sessions={historyQuery.data?.items ?? []}
            onDeleteSession={(id) => deleteMutation.mutate(id)}
          />
        }
        actions={
          <Button
            variant="outline"
            size="sm"
            nativeButton={false}
            render={<Link href={APP_ROUTES.RESEARCH} />}
          >
            <PlusIcon data-icon="inline-start" aria-hidden="true" />
            <span className="hidden sm:inline">New</span>
          </Button>
        }
      />

      <div className="flex min-h-0 flex-1 flex-col items-center justify-center p-6">
        <Empty className="max-w-md border-0">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <MessageCircleDashedIcon aria-hidden="true" />
            </EmptyMedia>
            <EmptyTitle className="text-lg">
              What are you looking to buy?
            </EmptyTitle>
            <EmptyDescription>
              Ask a buying question, paste a product URL, or attach catalog
              items with @ to get a cited report.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent className="gap-4">
            <ResearchSuggestions
              disabled={startMutation.isPending}
              onSelect={(prompt) =>
                void startResearchSession({ rawInput: prompt })
              }
            />
          </EmptyContent>
        </Empty>
      </div>

      <div className="shrink-0 px-3 pt-2 pb-4 sm:px-6 sm:pb-6">
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-2">
          {startMutation.error ? (
            <ErrorState error={startMutation.error} />
          ) : null}
          <ResearchComposer
            isPending={startMutation.isPending}
            onSubmit={async (payload) => {
              if (
                payload.mode === "COMPARE" &&
                !payload.rawInput &&
                payload.variantIds.length >= 2
              ) {
                const ids = payload.variantIds.slice(0, 3).join(",")
                router.push(
                  `${APP_ROUTES.COMPARE}?variantIds=${encodeURIComponent(ids)}`
                )
                return
              }
              await startResearchSession({
                rawInput: payload.rawInput,
                mode: payload.mode,
                productIds: payload.productIds,
                variantIds: payload.variantIds,
              })
            }}
          />
        </div>
      </div>
    </div>
  )
}
