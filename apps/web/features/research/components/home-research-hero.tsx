"use client"

import { useEffect, useState } from "react"
import type { QueryInputType, ResearchMode } from "@buywise/dtos/research"
import { useSession } from "@workspace/ui/components/auth"
import { useRouter } from "next/navigation"
import { cn } from "@workspace/ui/lib/utils"
import {
  BellRingIcon,
  ScaleIcon,
  ShieldCheckIcon,
  ShuffleIcon,
  SlidersHorizontalIcon,
  TrendingDownIcon,
} from "lucide-react"

import { ErrorState } from "@/components/state-feedback"
import { APP_ROUTES } from "@/constants/app-routes"
import { MESSAGES } from "@/constants/messages"
import { GuestUpgradePrompt } from "@/features/research/components/guest-upgrade-prompt"
import {
  detectQueryInputType,
  ResearchComposer,
} from "@/features/research/components/research-composer"
import { ResearchSuggestions } from "@/features/research/components/research-suggestions"
import {
  useDelayedResearchToast,
  useStartResearch,
} from "@/features/research/hooks/mutations"
import {
  createResearchIdempotencyKey,
  savePendingResearchDraft,
} from "@/features/research/utils/research.utils"
import { ApiError } from "@/lib/api-errors"
import { authClient } from "@/lib/auth-client"

export const HOME_CAPABILITY_CARDS = [
  {
    key: "evidence",
    icon: ShieldCheckIcon,
    ...MESSAGES.home.entryCards.evidence,
  },
  {
    key: "prices",
    icon: TrendingDownIcon,
    ...MESSAGES.home.entryCards.prices,
  },
  {
    key: "alerts",
    icon: BellRingIcon,
    ...MESSAGES.home.entryCards.alerts,
  },
  {
    key: "compare",
    icon: ScaleIcon,
    ...MESSAGES.home.entryCards.compare,
  },
  {
    key: "preferences",
    icon: SlidersHorizontalIcon,
    ...MESSAGES.home.entryCards.preferences,
  },
  {
    key: "alternatives",
    icon: ShuffleIcon,
    ...MESSAGES.home.entryCards.alternatives,
  },
] as const

type StartResearchPayload = {
  readonly rawInput: string
  readonly inputType?: QueryInputType
  readonly productIds?: string[]
  readonly variantIds?: string[]
  readonly mode?: ResearchMode
}

export function HomeResearchHero() {
  const router = useRouter()
  const { data: clientSession } = useSession(authClient)
  const startMutation = useStartResearch()
  const [authError, setAuthError] = useState<unknown>(null)
  const [lastPayload, setLastPayload] = useState<StartResearchPayload | null>(
    null
  )
  useDelayedResearchToast(startMutation.isPending)

  useEffect(() => {
    router.prefetch(APP_ROUTES.RESEARCH)
  }, [router])

  const startResearch = async (payload: StartResearchPayload) => {
    setLastPayload(payload)
    setAuthError(null)
    try {
      const inputType =
        payload.inputType ?? detectQueryInputType(payload.rawInput)
      const isCompareQuery = /\b(vs\.?|versus|compare)\b/i.test(
        payload.rawInput
      )
      if (!clientSession) {
        const session = await authClient.getSession()
        if (!session.data) {
          await authClient.signIn.anonymous()
        }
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
      if (
        err instanceof ApiError &&
        err.statusCode === 429 &&
        clientSession?.user.isAnonymous
      ) {
        savePendingResearchDraft({ rawInput: payload.rawInput })
      }
      if (err instanceof ApiError || err instanceof Error) {
        setAuthError(err)
      }
      throw err
    }
  }

  const activeError = authError ?? startMutation.error
  const isGuestQuotaError =
    activeError instanceof ApiError &&
    activeError.statusCode === 429 &&
    Boolean(clientSession?.user.isAnonymous)

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center gap-10 py-2">
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-5">
        <div className="flex flex-col items-center gap-3 text-center">
          <h1 className="text-3xl font-semibold tracking-[-0.025em] text-balance text-foreground sm:text-4xl">
            {MESSAGES.home.heroTitle}
          </h1>
          <p className="max-w-xl text-sm text-pretty text-muted-foreground sm:text-base">
            {MESSAGES.home.heroSubtitle}
          </p>
        </div>

        <div className="flex flex-col gap-4">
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
              await startResearch({
                rawInput: payload.rawInput,
                inputType: payload.inputType,
                mode: payload.mode,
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

        {isGuestQuotaError ? (
          <GuestUpgradePrompt redirectTo={APP_ROUTES.RESEARCH} />
        ) : activeError ? (
          <ErrorState
            error={activeError}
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
      </div>

      <section
        aria-labelledby="home-capabilities-heading"
        className="flex flex-col gap-5 border-t border-border/60 pt-8"
      >
        <h2
          id="home-capabilities-heading"
          className="text-center text-xs font-medium tracking-wider text-muted-foreground uppercase"
        >
          {MESSAGES.home.capabilitiesTitle}
        </h2>
        <div className="relative z-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3">
          {HOME_CAPABILITY_CARDS.map((item, index) => {
            const Icon = item.icon
            return (
              <div
                key={item.key}
                className={cn(
                  "group/feature relative flex flex-col border-border/60 py-5",
                  index % 2 === 0 && "md:border-r lg:border-r-0",
                  index < 4 && "md:border-b lg:border-b-0",
                  index % 3 !== 2 && "lg:border-r",
                  index < 3 && "lg:border-b"
                )}
              >
                {index < 3 ? (
                  <div className="pointer-events-none absolute inset-0 h-full w-full bg-linear-to-t from-muted/40 to-transparent opacity-0 transition duration-200 group-hover/feature:opacity-100" />
                ) : (
                  <div className="pointer-events-none absolute inset-0 h-full w-full bg-linear-to-b from-muted/40 to-transparent opacity-0 transition duration-200 group-hover/feature:opacity-100" />
                )}
                <div className="relative z-10 mb-2.5 px-6 text-muted-foreground transition-colors duration-200 group-hover/feature:text-primary">
                  <Icon className="size-4" aria-hidden="true" />
                </div>
                <div className="relative z-10 mb-1 px-6 text-sm font-medium">
                  <div className="absolute inset-y-0 left-0 h-4 w-1 origin-center rounded-tr-full rounded-br-full bg-border transition-all duration-200 group-hover/feature:h-5 group-hover/feature:bg-primary" />
                  <span className="inline-block text-foreground transition duration-200 group-hover/feature:translate-x-1.5">
                    {item.title}
                  </span>
                </div>
                <p className="relative z-10 px-6 text-xs leading-relaxed text-muted-foreground">
                  {item.description}
                </p>
              </div>
            )
          })}
        </div>
      </section>
    </div>
  )
}
