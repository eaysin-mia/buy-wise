import { describe, expect, it } from "vitest"

import { APP_ROUTES } from "@/constants/app-routes"
import { HOME_ENTRY_CARDS } from "@/features/research/components/home-research-hero"
import { detectQueryInputType } from "@/features/research/components/research-composer"
import {
  isReportDataStale,
  isReportVersionCurrent,
  isResearchActiveStatus,
} from "@/features/research/utils/research.utils"

describe("research utils & composer input detection", () => {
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

  it("defines four non-overlapping landing page capability cards", () => {
    expect(HOME_ENTRY_CARDS).toHaveLength(4)
    expect(HOME_ENTRY_CARDS.map((card) => card.href)).toEqual([
      APP_ROUTES.RESEARCH,
      APP_ROUTES.COMPARE,
      APP_ROUTES.SEARCH,
      null,
    ])
    expect(HOME_ENTRY_CARDS.map((card) => card.title)).toEqual([
      "Evidence-Backed Reports",
      "Compare Variants",
      "Search & Alternatives",
      "Match Your Needs",
    ])
  })
})
