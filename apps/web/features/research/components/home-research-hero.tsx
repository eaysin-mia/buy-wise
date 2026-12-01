"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card"
import Link from "next/link"

import { ErrorState } from "@/components/state-feedback"
import { APP_ROUTES } from "@/constants/app-routes"
import { MESSAGES } from "@/constants/messages"
import {
  type AttachedProductMention,
  ResearchComposer,
  type ResearchSlashCommand,
} from "@/features/research/components/research-composer"
import { useStartResearch } from "@/features/research/hooks/mutations"
import { createResearchIdempotencyKey } from "@/features/research/utils/research.utils"
import { ApiError } from "@/lib/api-errors"
import { authClient } from "@/lib/auth-client"

const ENTRY_CARDS = [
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
    href: APP_ROUTES.RESEARCH,
    ...MESSAGES.home.entryCards.needs,
  },
] as const

export function HomeResearchHero() {
  const router = useRouter()
  const startMutation = useStartResearch()
  const [authError, setAuthError] = useState<unknown>(null)

  const handleSlashAction = (
    command: ResearchSlashCommand,
    mentions: readonly AttachedProductMention[]
  ) => {
    const first = mentions[0]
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

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-3">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
          {MESSAGES.home.heroTitle}
        </h1>
        <p className="max-w-2xl text-base text-muted-foreground">
          {MESSAGES.home.heroSubtitle}
        </p>
      </div>

      <ResearchComposer
        isPending={startMutation.isPending}
        onSlashAction={handleSlashAction}
        onSubmit={async (payload) => {
          setAuthError(null)
          try {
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
          } catch (err) {
            if (err instanceof ApiError || err instanceof Error) {
              setAuthError(err)
            }
          }
        }}
      />

      {authError || startMutation.error ? (
        <ErrorState error={authError ?? startMutation.error} />
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {ENTRY_CARDS.map((card) => (
          <Link key={card.key} href={card.href} className="group block">
            <Card className="h-full transition-colors group-hover:border-primary/50">
              <CardHeader>
                <CardTitle className="text-base">{card.title}</CardTitle>
                <CardDescription>{card.description}</CardDescription>
              </CardHeader>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  )
}
