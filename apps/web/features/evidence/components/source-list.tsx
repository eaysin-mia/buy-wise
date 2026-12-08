import { Badge } from "@workspace/ui/components/badge"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card"
import { ExternalLinkIcon } from "lucide-react"

import { ClaimKindBadge } from "@/features/evidence/components/claim-kind-badge"
import type { EvidenceChipData } from "@/features/evidence/components/evidence-chip"
import { FreshnessStamp } from "@/components/freshness-stamp"
import { UnverifiedNote } from "@/components/unverified-note"
import { safeHttpUrl } from "@/utils"

export interface SourceListProps {
  readonly sources: readonly EvidenceChipData[]
  readonly title?: string
  readonly description?: string
}

interface GroupedSource {
  readonly key: string
  readonly primary: EvidenceChipData
  readonly count: number
}

function groupSourcesByOrigin(
  sources: readonly EvidenceChipData[]
): GroupedSource[] {
  const groups = new Map<string, GroupedSource>()
  for (const src of sources) {
    const key = `${src.url || src.sourceName}::${src.claimKind}`
    const existing = groups.get(key)
    if (!existing) {
      groups.set(key, { key, primary: src, count: 1 })
    } else {
      groups.set(key, {
        ...existing,
        count: existing.count + 1,
      })
    }
  }
  return [...groups.values()]
}

export function SourceList({
  sources,
  title = "Cited Sources",
  description = "Verified evidence records referenced above.",
}: SourceListProps) {
  const groupedSources = groupSourcesByOrigin(sources)

  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        {groupedSources.length === 0 ? (
          <UnverifiedNote />
        ) : (
          <ul className="flex flex-col gap-3">
            {groupedSources.map(({ key, primary, count }) => {
              const safeUrl = safeHttpUrl(primary.url)
              return (
                <li
                  key={key}
                  className="flex flex-col gap-1.5 rounded-lg border p-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium">
                        {primary.sourceName}
                      </span>
                      <ClaimKindBadge kind={primary.claimKind} />
                      {count > 1 ? (
                        <Badge variant="outline">{count} records</Badge>
                      ) : null}
                    </div>
                    <FreshnessStamp lastCheckedAt={primary.observedAt} />
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {primary.claim}
                  </p>
                  {safeUrl ? (
                    <a
                      href={safeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex w-fit items-center gap-1 text-xs font-medium text-primary hover:underline"
                    >
                      <span>Open source</span>
                      <ExternalLinkIcon
                        className="size-3 shrink-0"
                        aria-hidden="true"
                      />
                    </a>
                  ) : null}
                </li>
              )
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}
