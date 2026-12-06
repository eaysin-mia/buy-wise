"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemTitle,
} from "@workspace/ui/components/item"
import { ArrowRightIcon } from "lucide-react"

import { ErrorState } from "@/components/state-feedback"
import { APP_ROUTES } from "@/constants/app-routes"
import { MESSAGES } from "@/constants/messages"
import {
  type AttachedProductMention,
  detectQueryInputType,
  ResearchComposer,
  type ResearchSlashCommand,
} from "@/features/research/components/research-composer"
import { ResearchSuggestions } from "@/features/research/components/research-suggestions"
import { useStartResearch } from "@/features/research/hooks/mutations"
import { createResearchIdempotencyKey } from "@/features/research/utils/research.utils"
import { ApiError } from "@/lib/api-errors"
import { authClient } from "@/lib/auth-client"

export const HOME_ENTRY_CARDS = [
  {
    key: "research",
    href: APP_ROUTES.RESEARCH,
    ...MESSAGES.home.entryCards.research,
  },
  {
    key: "compare",
    href: APP_ROUTES.COMPARE,
    ...MESSAGES.home.entryCards.compare,
  },
  {
    key: "alternatives",
    href: APP_ROUTES.SEARCH,
    ...MESSAGES.home.entryCards.alternatives,
  },
  {
    key: "needs",
    href: null,
    ...MESSAGES.home.entryCards.needs,
  },
] as const

type StartResearchPayload = {
  readonly rawInput: string
  readonly productIds?: string[]
  readonly variantIds?: string[]
  readonly mode?: "QUICK" | "PRODUCT" | "COMPARE" | "REQUIREMENTS"
}

export function HomeResearchHero() {
  const router = useRouter()
  const startMutation = useStartResearch()
  const [authError, setAuthError] = useState<unknown>(null)
  const [lastPayload, setLastPayload] = useState<StartResearchPayload | null>(
    null
  )
  const [focusRequest, setFocusRequest] = useState<{
    readonly id: number
  } | null>(null)

  const handleSlashAction = (
    command: ResearchSlashCommand,
    mentions: readonly AttachedProductMention[]
  ) => {
    const first = mentions[0]
    if (command === "/quick" && first) {
      void startResearch({
        rawInput: first.label,
        productIds: [first.productId],
        variantIds: first.variantId ? [first.variantId] : [],
        mode: "QUICK",
      }).catch(() => undefined)
      return
    }
    if (command === "/compare") {
      const variantIds = mentions
        .map((m) => m.variantId)
        .filter((id): id is string => Boolean(id))
        .slice(0, 3)
      const qs =
        variantIds.length > 0
          ? `?variantIds=${encodeURIComponent(variantIds.join(","))}`
          : ""
      router.push(`${APP_ROUTES.COMPARE}${qs}`)
      return
    }
    if (command === "/alternatives" && first?.slug) {
      router.push(APP_ROUTES.ALTERNATIVES(first.slug))
      return
    }
    if (
      (command === "/prices" ||
        command === "/specs" ||
        command === "/reviews") &&
      first?.slug
    ) {
      router.push(APP_ROUTES.PRODUCT(first.slug))
      return
    }
    router.push(APP_ROUTES.SEARCH)
  }

  const startResearch = async (payload: StartResearchPayload) => {
    setLastPayload(payload)
    setAuthError(null)
    try {
      const inputType = detectQueryInputType(payload.rawInput)
      const isCompareQuery = /\b(vs\.?|versus|compare)\b/i.test(
        payload.rawInput
      )
      const session = await authClient.getSession()
      if (!session.data) {
        await authClient.signIn.anonymous()
      }
      const created = await startMutation.mutateAsync({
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
      })
      router.push(APP_ROUTES.RESEARCH_SESSION(created.id))
    } catch (err) {
      if (err instanceof ApiError || err instanceof Error) {
        setAuthError(err)
      }
      throw err
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center gap-8 py-6">
      <div className="flex flex-col items-center gap-3 text-center">
        <h1 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
          {MESSAGES.home.heroTitle}
        </h1>
        <p className="max-w-xl text-sm text-pretty text-muted-foreground sm:text-base">
          {MESSAGES.home.heroSubtitle}
        </p>
      </div>

      <div className="flex flex-col gap-4">
        <ResearchComposer
          isPending={startMutation.isPending}
          focusRequest={focusRequest}
          onSlashAction={handleSlashAction}
          onSubmit={async (payload) => {
            await startResearch({
              rawInput: payload.rawInput,
              productIds: payload.productIds,
              variantIds: payload.variantIds,
            })
          }}
        />

        <ResearchSuggestions
          disabled={startMutation.isPending}
          onSelect={(prompt) =>
            void startResearch({ rawInput: prompt }).catch(() => undefined)
          }
        />
      </div>

      {authError || startMutation.error ? (
        <ErrorState
          error={authError ?? startMutation.error}
          isRetrying={startMutation.isPending}
          onRetry={
            lastPayload
              ? () => {
                  void startResearch(lastPayload).catch(() => undefined)
                }
              : undefined
          }
        />
      ) : null}

      <div className="grid gap-3 pt-2 sm:grid-cols-2">
        {HOME_ENTRY_CARDS.map((item) => (
          <Item
            key={item.key}
            variant="outline"
            render={
              item.href ? (
                <Link href={item.href} />
              ) : (
                <button
                  type="button"
                  className="w-full cursor-pointer text-left"
                  onClick={() =>
                    setFocusRequest((prev) => ({ id: (prev?.id ?? 0) + 1 }))
                  }
                />
              )
            }
          >
            <ItemContent>
              <ItemTitle>{item.title}</ItemTitle>
              <ItemDescription>{item.description}</ItemDescription>
            </ItemContent>
            <ItemActions>
              <ArrowRightIcon aria-hidden="true" />
            </ItemActions>
          </Item>
        ))}
      </div>
    </div>
  )
}
