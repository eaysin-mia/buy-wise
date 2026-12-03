"use client"

import type { ClaimKind, SourceMonetization } from "@buywise/dtos"
import type { EvidenceDto } from "@buywise/dtos/evidence"
import type { ReportSourceCitationDto } from "@buywise/dtos/research"
import { Badge } from "@workspace/ui/components/badge"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@workspace/ui/components/popover"
import { ExternalLinkIcon, FileCheck2Icon } from "lucide-react"

import { ClaimKindBadge } from "@/features/evidence/components/claim-kind-badge"
import { FreshnessStamp } from "@/components/freshness-stamp"
import { cn, safeHttpUrl } from "@/utils"

export interface EvidenceChipData {
  readonly id: string
  readonly sourceName: string
  readonly claim: string
  readonly claimKind: ClaimKind
  readonly url: string
  readonly observedAt: string
  readonly monetization?: SourceMonetization
}

export function fromEvidenceDto(
  ev: EvidenceDto,
  sourceName?: string
): EvidenceChipData {
  let fallbackHost: string = ev.sourceType
  try {
    fallbackHost = new URL(ev.url).hostname.replace(/^www\./, "")
  } catch {
    fallbackHost = ev.sourceType
  }
  return {
    id: ev.id,
    sourceName: sourceName ?? fallbackHost,
    claim: ev.claim,
    claimKind: ev.claimKind,
    url: ev.url,
    observedAt: ev.observedAt,
  }
}

export function fromReportSourceDto(
  src: ReportSourceCitationDto
): EvidenceChipData {
  return {
    id: src.evidenceId,
    sourceName: src.sourceName,
    claim: src.claim,
    claimKind: src.claimKind,
    url: src.url,
    observedAt: src.observedAt,
    ...(src.monetization ? { monetization: src.monetization } : {}),
  }
}

export interface EvidenceChipProps {
  readonly item: EvidenceChipData
  readonly className?: string
}

export function EvidenceChip({ item, className }: EvidenceChipProps) {
  const safeUrl = safeHttpUrl(item.url)

  return (
    <Popover>
      <PopoverTrigger
        render={
          <button
            type="button"
            className={cn("inline-flex items-center rounded-md", className)}
          >
            <Badge variant="secondary" className="gap-1 font-normal">
              <FileCheck2Icon data-icon="inline-start" aria-hidden="true" />
              <span className="max-w-36 truncate">{item.sourceName}</span>
            </Badge>
          </button>
        }
      />
      <PopoverContent className="flex w-80 flex-col gap-3" align="start">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <ClaimKindBadge kind={item.claimKind} />
            {item.monetization === "AFFILIATE" ||
            item.monetization === "SPONSORED" ? (
              <Badge variant="outline" className="text-xs font-normal">
                {item.monetization === "AFFILIATE"
                  ? "Affiliate list"
                  : "Sponsored"}
              </Badge>
            ) : null}
          </div>
          <FreshnessStamp lastCheckedAt={item.observedAt} />
        </div>
        <p className="text-sm leading-relaxed text-foreground">{item.claim}</p>
        {safeUrl ? (
          <a
            href={safeUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
          >
            <span className="truncate">{item.sourceName}</span>
            <ExternalLinkIcon className="size-3 shrink-0" aria-hidden="true" />
          </a>
        ) : null}
      </PopoverContent>
    </Popover>
  )
}
