import type { ResearchReportDto, ResearchStatus } from "@buywise/dtos/research"

export const CURRENT_REPORT_SCHEMA_VERSION = 2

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
