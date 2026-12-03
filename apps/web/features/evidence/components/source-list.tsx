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

export function SourceList({
  sources,
  title = "Cited Sources",
  description = "Verified evidence records referenced above.",
}: SourceListProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        {sources.length === 0 ? (
          <UnverifiedNote />
        ) : (
          <ul className="flex flex-col gap-3">
            {sources.map((src) => {
              const safeUrl = safeHttpUrl(src.url)
              return (
                <li
                  key={src.id}
                  className="flex flex-col gap-1.5 rounded-lg border p-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium">
                        {src.sourceName}
                      </span>
                      <ClaimKindBadge kind={src.claimKind} />
                    </div>
                    <FreshnessStamp lastCheckedAt={src.observedAt} />
                  </div>
                  <p className="text-sm text-muted-foreground">{src.claim}</p>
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
