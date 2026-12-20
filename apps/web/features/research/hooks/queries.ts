import type { CursorPaginationQueryDto } from "@buywise/dtos"
import { queryOptions, useQuery } from "@tanstack/react-query"

import {
  getResearchReport,
  getResearchSession,
  getSharedResearchReport,
  listResearchHistory,
  listResearchMessages,
} from "@/features/research/lib/api"
import { isResearchActiveStatus } from "@/features/research/utils/research.utils"

const RESEARCH_POLL_INTERVAL_MS = 2000

export function getResearchPollIntervalMs(elapsedMs: number): number {
  if (elapsedMs >= 120_000) return 10_000
  if (elapsedMs >= 30_000) return 5_000
  return RESEARCH_POLL_INTERVAL_MS
}

export const researchKeys = {
  all: ["research"] as const,
  history: (query?: Partial<CursorPaginationQueryDto>) =>
    [...researchKeys.all, "history", query ?? {}] as const,
  session: (sessionId: string) =>
    [...researchKeys.all, "session", sessionId] as const,
  report: (sessionId: string) =>
    [...researchKeys.all, "report", sessionId] as const,
  sharedReport: (token: string) =>
    [...researchKeys.all, "sharedReport", token] as const,
  messages: (sessionId: string, query?: Partial<CursorPaginationQueryDto>) =>
    [...researchKeys.all, "messages", sessionId, query ?? {}] as const,
}

export const researchHistoryQueryOptions = (
  query?: Partial<CursorPaginationQueryDto>
) =>
  queryOptions({
    queryKey: researchKeys.history(query),
    queryFn: () => listResearchHistory(query),
  })

export const researchSessionQueryOptions = (sessionId: string) =>
  queryOptions({
    queryKey: researchKeys.session(sessionId),
    queryFn: () => getResearchSession(sessionId),
    enabled: Boolean(sessionId),
    refetchOnWindowFocus: true,
    refetchInterval: (query) => {
      const status = query.state.data?.status
      if (!status || !isResearchActiveStatus(status)) return false
      const elapsedMs = Date.now() - query.state.dataUpdatedAt
      return getResearchPollIntervalMs(elapsedMs)
    },
  })

export const researchReportQueryOptions = (sessionId: string, enabled = true) =>
  queryOptions({
    queryKey: researchKeys.report(sessionId),
    queryFn: () => getResearchReport(sessionId),
    enabled: Boolean(sessionId) && enabled,
  })

export const sharedResearchReportQueryOptions = (token: string) =>
  queryOptions({
    queryKey: researchKeys.sharedReport(token),
    queryFn: () => getSharedResearchReport(token),
    enabled: Boolean(token),
  })

export const researchMessagesQueryOptions = (
  sessionId: string,
  query?: Partial<CursorPaginationQueryDto>,
  enabled = true
) =>
  queryOptions({
    queryKey: researchKeys.messages(sessionId, query),
    queryFn: () => listResearchMessages(sessionId, query),
    enabled: Boolean(sessionId) && enabled,
  })

export function useResearchHistory(query?: Partial<CursorPaginationQueryDto>) {
  return useQuery(researchHistoryQueryOptions(query))
}

export function useResearchSession(sessionId: string) {
  return useQuery(researchSessionQueryOptions(sessionId))
}

export function useResearchReport(sessionId: string, enabled = true) {
  return useQuery(researchReportQueryOptions(sessionId, enabled))
}

export function useSharedResearchReport(token: string) {
  return useQuery(sharedResearchReportQueryOptions(token))
}

export function useResearchMessages(
  sessionId: string,
  query?: Partial<CursorPaginationQueryDto>,
  enabled = true
) {
  return useQuery(researchMessagesQueryOptions(sessionId, query, enabled))
}
