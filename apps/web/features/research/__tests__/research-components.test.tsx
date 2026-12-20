import { describe, expect, it } from "vitest"

import { HOME_CAPABILITY_CARDS } from "@/features/research/components/home-research-hero"
import {
  detectQueryInputType,
  formatFollowUpWithFocus,
  getActionsForContext,
} from "@/features/research/components/research-composer"
import {
  consumePendingResearchDraft,
  isReportDataStale,
  isReportVersionCurrent,
  isResearchActiveStatus,
  savePendingResearchDraft,
} from "@/features/research/utils/research.utils"
import { getResearchPollIntervalMs } from "@/features/research/hooks/queries"

describe("research utils & composer input detection", () => {
  it("backs off active-session polling predictably", () => {
    expect(getResearchPollIntervalMs(0)).toBe(2_000)
    expect(getResearchPollIntervalMs(30_000)).toBe(5_000)
    expect(getResearchPollIntervalMs(120_000)).toBe(10_000)
  })
  it("detects URL, PRODUCT_NAME, and NATURAL_LANGUAGE inputs deterministically", () => {
    expect(detectQueryInputType("https://example.com/product/pixel-9")).toBe(
      "URL"
    )
    expect(detectQueryInputType("Sony WH-1000XM5")).toBe("PRODUCT_NAME")
    expect(detectQueryInputType("best laptop under 100k for coding")).toBe(
      "NATURAL_LANGUAGE"
    )
  })

  it("evaluates active research polling and report staleness accurately", () => {
    expect(isResearchActiveStatus("QUEUED")).toBe(true)
    expect(isResearchActiveStatus("RUNNING")).toBe(true)
    expect(isResearchActiveStatus("COMPLETED")).toBe(false)

    const report = {
      id: "65f1a2b3c4d5e6f7a8b9c001",
      sessionId: "65f1a2b3c4d5e6f7a8b9c002",
      userId: "user-1",
      schemaVersion: 2,
      verdict: "BUY_NOW" as const,
      blocks: [],
      notices: [],
      fit: [],
      priceSnapshot: [],
      sources: [],
      dataSnapshotAt: "2026-12-01T00:00:00.000Z",
      staleAfter: "2026-12-01T06:00:00.000Z",
      modelInfo: {
        provider: "gemini",
        model: "gemini-2.0-flash",
        promptVersion: "research-synthesizer.v1",
      },
      createdAt: "2026-12-01T00:00:00.000Z",
      updatedAt: "2026-12-01T00:00:00.000Z",
    }

    expect(isReportVersionCurrent(report)).toBe(true)
    expect(
      isReportDataStale(report, Date.parse("2026-12-01T05:00:00.000Z"))
    ).toBe(false)
    expect(
      isReportDataStale(report, Date.parse("2026-12-01T07:00:00.000Z"))
    ).toBe(true)
  })

  it("defines six core BuyWise capability cards on the landing page", () => {
    expect(HOME_CAPABILITY_CARDS).toHaveLength(6)
    expect(HOME_CAPABILITY_CARDS.map((card) => card.title)).toEqual([
      "Evidence-Backed Reports",
      "Price History & Discounts",
      "Price Drop Alerts & Notifications",
      "Side-by-Side Comparison",
      "Personalized Fit & Preferences",
      "Smart Alternatives",
    ])
  })

  it("filters composer actions by context and formats follow-up focus cleanly", () => {
    const newResearchActions = getActionsForContext("new-research")
    expect(newResearchActions.map((a) => a.command)).toEqual([
      "/quick",
      "/compare",
      "/alternatives",
      "/deep",
      "/prices",
      "/specs",
      "/reviews",
    ])
    expect(newResearchActions.every((a) => a.placeholderHint.length > 0)).toBe(
      true
    )

    const followUpActions = getActionsForContext("follow-up")
    expect(followUpActions.map((a) => a.command)).toEqual([
      "/compare",
      "/alternatives",
      "/prices",
      "/specs",
      "/reviews",
    ])

    expect(formatFollowUpWithFocus("Is it worth it?", "PRICES")).toBe(
      "Focus on current BDT seller prices and 90-day price history: Is it worth it?"
    )
    expect(formatFollowUpWithFocus("Is it worth it?")).toBe("Is it worth it?")
  })

  it("saves, consumes once, and expires pending research drafts", () => {
    savePendingResearchDraft({ rawInput: "Best laptop under 100k" })
    expect(consumePendingResearchDraft()).toEqual({
      rawInput: "Best laptop under 100k",
    })
    expect(consumePendingResearchDraft()).toBeNull()
  })
})
