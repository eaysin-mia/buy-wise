import { queryOptions, useQuery } from "@tanstack/react-query"

import { getResearchReport } from "@/features/research/lib/api"

export const researchKeys = {
  all: ["research"] as const,
  report: (sessionId: string) =>
    [...researchKeys.all, "report", sessionId] as const,
}

export const researchReportQueryOptions = (sessionId: string) =>
  queryOptions({
    queryKey: researchKeys.report(sessionId),
    queryFn: () => getResearchReport(sessionId),
    enabled: Boolean(sessionId),
  })

export function useResearchReport(sessionId: string) {
  return useQuery(researchReportQueryOptions(sessionId))
}
