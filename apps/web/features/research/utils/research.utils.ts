import type { ResearchReportDto, ResearchStatus } from "@buywise/dtos/research"
import { z } from "zod"

export const CURRENT_REPORT_SCHEMA_VERSION = 2
const PENDING_RESEARCH_DRAFT_KEY = "buywise:pending_research_draft"

const PendingResearchDraftSchema = z.object({
  rawInput: z.string().max(2000),
  createdAtMs: z.number().finite(),
})

export type PendingResearchDraft = {
  readonly rawInput: string
}

const DRAFT_TTL_MS = 30 * 60 * 1000

export function savePendingResearchDraft(draft: PendingResearchDraft): void {
  if (typeof window === "undefined") {
    return
  }
  const trimmed = draft.rawInput.trim()
  if (!trimmed) {
    return
  }
  try {
    window.sessionStorage.setItem(
      PENDING_RESEARCH_DRAFT_KEY,
      JSON.stringify({ rawInput: trimmed, createdAtMs: Date.now() })
    )
  } catch {
    // Ignore storage quota or privacy-mode errors
  }
}

export function consumePendingResearchDraft(
  nowMs = Date.now()
): PendingResearchDraft | null {
  if (typeof window === "undefined") {
    return null
  }
  try {
    const raw = window.sessionStorage.getItem(PENDING_RESEARCH_DRAFT_KEY)
    if (!raw) {
      return null
    }
    window.sessionStorage.removeItem(PENDING_RESEARCH_DRAFT_KEY)
    const parsed = PendingResearchDraftSchema.safeParse(JSON.parse(raw))
    if (!parsed.success) {
      return null
    }
    if (nowMs - parsed.data.createdAtMs > DRAFT_TTL_MS) {
      return null
    }
    return { rawInput: parsed.data.rawInput }
  } catch {
    return null
  }
}

export function createResearchIdempotencyKey(): string {
  return crypto.randomUUID()
}

export function isResearchActiveStatus(status: ResearchStatus): boolean {
  return status === "QUEUED" || status === "RUNNING"
}

export function isReportVersionCurrent(report: ResearchReportDto): boolean {
  return report.schemaVersion === CURRENT_REPORT_SCHEMA_VERSION
}

export function isReportDataStale(
  report: ResearchReportDto,
  nowMs = Date.now()
): boolean {
  const staleAtMs = Date.parse(report.staleAfter)
  return Number.isFinite(staleAtMs) && staleAtMs <= nowMs
}
