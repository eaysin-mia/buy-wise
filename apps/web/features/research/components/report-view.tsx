"use client"

import type {
  FeedbackAction,
  ResearchFeedbackDto,
  ResearchMode,
  ResearchReportDto,
} from "@buywise/dtos/research"
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/alert"
import { Button } from "@workspace/ui/components/button"
import { Item, ItemActions, ItemContent } from "@workspace/ui/components/item"
import { Spinner } from "@workspace/ui/components/spinner"
import {
  Trace,
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
  TraceIcon,
  TraceLine,
  TraceTitle,
} from "@workspace/ui/components/trace"
import {
  AlertTriangleIcon,
  GlobeIcon,
  RefreshCwIcon,
  Share2Icon,
  Trash2Icon,
} from "lucide-react"

import { FreshnessStamp } from "@/components/freshness-stamp"
import { Money } from "@/components/money"
import { UnverifiedNote } from "@/components/unverified-note"
import { MESSAGES } from "@/constants/messages"
import { ClaimKindBadge } from "@/features/evidence/components/claim-kind-badge"
import {
  EvidenceChip,
  fromReportSourceDto,
} from "@/features/evidence/components/evidence-chip"
import { SourceList } from "@/features/evidence/components/source-list"
import { FitCard } from "@/features/research/components/fit-card"
import { MarkdownContent } from "@/features/research/components/markdown-content"
import { NeedsCheckList } from "@/features/research/components/needs-check-list"
import { NoticeBar } from "@/features/research/components/notice-bar"
import { PriceTokenText } from "@/features/research/components/price-token-text"
import { VerdictBanner } from "@/features/research/components/verdict-banner"
import {
  isReportDataStale,
  isReportVersionCurrent,
} from "@/features/research/utils/research.utils"

export interface ReportViewProps {
  readonly report: ResearchReportDto
  readonly mode?: ResearchMode
  readonly isShared?: boolean
  readonly shareUrl?: string
  readonly onShare?: () => void
  readonly onUnshare?: () => void
  readonly onRegenerate?: () => void
  readonly isSharing?: boolean
  readonly isRegenerating?: boolean
  readonly feedback?: readonly ResearchFeedbackDto[]
  readonly onFeedback?: (productId: string, action: FeedbackAction) => void
  readonly isSubmittingFeedback?: boolean
  readonly onFollowUp?: (question: string) => void
  readonly onStartNewResearch?: (prompt: string) => void
  readonly isFollowingUp?: boolean
}

export function ReportView({
  report,
  mode,
  isShared = false,
  shareUrl,
  onShare,
  onUnshare,
  onRegenerate,
  isSharing = false,
  isRegenerating = false,
  feedback = [],
  onFeedback,
  isSubmittingFeedback = false,
  onFollowUp,
  onStartNewResearch,
  isFollowingUp = false,
}: ReportViewProps) {
  const mappedSources = report.sources.map(fromReportSourceDto)
  const evidenceById = new Map(mappedSources.map((s) => [s.id, s]))

  const versionMismatch = !isReportVersionCurrent(report)
  const dataStale = isReportDataStale(report)
  const isOutOfScope = report.notices.some((n) => n.code === "OUT_OF_SCOPE")
  const isMetaHelp = report.notices.some((n) => n.code === "META_HELP")
  const hasStaleNotice = report.notices.some((n) => n.code === "STALE_DATA")
  const verdictBlock = report.blocks.find((b) => b.type === "verdict")

  if (isOutOfScope) {
    return (
      <div className="flex flex-col gap-4">
        <NoticeBar
          notices={report.notices.filter((n) => n.code === "OUT_OF_SCOPE")}
        />
      </div>
    )
  }

  if (isMetaHelp) {
    const summaryBlocks = report.blocks.filter((b) => b.type === "summary")
    const followupBlocks = report.blocks.filter((b) => b.type === "followups")

    return (
      <div className="flex flex-col gap-5">
        <NoticeBar
          notices={report.notices.filter((n) => n.code === "META_HELP")}
        />
        {summaryBlocks.map((block, idx) => (
          <section
            key={`meta-summary-${idx}`}
            className="flex flex-col gap-2.5"
          >
            {block.title ? (
              <h3 className="text-base font-semibold tracking-tight text-foreground">
                {block.title}
              </h3>
            ) : null}
            {block.body ? <MarkdownContent content={block.body} /> : null}
            {block.claims.length > 0 ? (
              <ul className="flex flex-col gap-1.5 border-l-2 border-border/70 pl-3.5 text-sm text-muted-foreground">
                {block.claims.map((claim, cIdx) => (
                  <li key={`meta-claim-${idx}-${cIdx}`}>{claim.text}</li>
                ))}
              </ul>
            ) : null}
          </section>
        ))}
        {followupBlocks.map((block, idx) =>
          block.suggestions.length > 0 ? (
            <section
              key={`meta-followups-${idx}`}
              className="flex flex-col gap-2"
            >
              <h3 className="text-sm font-semibold tracking-tight text-foreground">
                Try asking
              </h3>
              {onStartNewResearch || onFollowUp ? (
                <div className="flex flex-wrap gap-2">
                  {block.suggestions.map((suggestion, sIdx) => (
                    <Button
                      key={`meta-followup-${sIdx}`}
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={isFollowingUp}
                      onClick={() =>
                        (onStartNewResearch ?? onFollowUp)?.(suggestion)
                      }
                    >
                      {suggestion}
                    </Button>
                  ))}
                </div>
              ) : (
                <ul className="flex flex-col gap-1 text-sm text-muted-foreground">
                  {block.suggestions.map((suggestion, sIdx) => (
                    <li key={`meta-followup-${sIdx}`}>• {suggestion}</li>
                  ))}
                </ul>
              )}
            </section>
          ) : null
        )}
      </div>
    )
  }

  const getBlockPriority = (type: string): number => {
    if (type === "followups") return 9
    if (mode === "QUICK") {
      if (type === "price") return 0
      if (type === "specs") return 1
      return 2
    }
    if (mode === "COMPARE") {
      if (type === "specs") return 0
      if (type === "pros_cons") return 1
      if (type === "summary") return 2
      return 3
    }
    return 0
  }

  const orderedBlocks =
    mode === "QUICK" || mode === "COMPARE"
      ? [...report.blocks].sort(
          (a, b) => getBlockPriority(a.type) - getBlockPriority(b.type)
        )
      : report.blocks

  return (
    <div className="flex flex-col gap-6">
      {onShare || onUnshare || onRegenerate ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span>Snapshot:</span>
            <FreshnessStamp lastCheckedAt={report.dataSnapshotAt} />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {onRegenerate ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isRegenerating}
                onClick={onRegenerate}
              >
                {isRegenerating ? (
                  <Spinner data-icon="inline-start" />
                ) : (
                  <RefreshCwIcon data-icon="inline-start" aria-hidden="true" />
                )}
                <span>Regenerate</span>
              </Button>
            ) : null}
            {isShared && onUnshare ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isSharing}
                onClick={onUnshare}
              >
                <Trash2Icon data-icon="inline-start" aria-hidden="true" />
                <span>{MESSAGES.common.unshare}</span>
              </Button>
            ) : onShare ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isSharing}
                onClick={onShare}
              >
                {isSharing ? (
                  <Spinner data-icon="inline-start" />
                ) : (
                  <Share2Icon data-icon="inline-start" aria-hidden="true" />
                )}
                <span>{MESSAGES.common.share}</span>
              </Button>
            ) : null}
          </div>
        </div>
      ) : null}

      {shareUrl ? (
        <Alert>
          <Share2Icon aria-hidden="true" />
          <AlertTitle>Public share link active</AlertTitle>
          <AlertDescription className="truncate text-xs">
            <a
              href={shareUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="underline underline-offset-4"
            >
              {shareUrl}
            </a>
          </AlertDescription>
        </Alert>
      ) : null}

      {versionMismatch || (dataStale && !hasStaleNotice) ? (
        <Alert>
          <AlertTriangleIcon aria-hidden="true" />
          <AlertTitle>Report notice</AlertTitle>
          <AlertDescription>
            {versionMismatch
              ? MESSAGES.research.staleSchemaBanner
              : MESSAGES.research.staleDataBanner}
          </AlertDescription>
        </Alert>
      ) : null}

      <VerdictBanner
        verdict={report.verdict}
        conditionText={
          verdictBlock?.type === "verdict"
            ? verdictBlock.condition?.text
            : undefined
        }
      />

      {report.notices && report.notices.length > 0 ? (
        <NoticeBar notices={report.notices} />
      ) : null}

      {report.priceSnapshot.length > 0 ? (
        <section className="flex flex-col gap-2.5">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="text-sm font-semibold tracking-tight text-foreground">
              Verified price snapshot
            </h3>
            <FreshnessStamp lastCheckedAt={report.dataSnapshotAt} />
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {report.priceSnapshot.map((snap) => (
              <Item
                key={`${snap.variantId}-${snap.listingId}`}
                variant="outline"
                size="sm"
              >
                <ItemContent>
                  <Money
                    value={{
                      amountMinor: snap.priceMinor,
                      currency: snap.currency,
                    }}
                  />
                </ItemContent>
                <ItemActions>
                  <FreshnessStamp lastCheckedAt={snap.observedAt} />
                </ItemActions>
              </Item>
            ))}
          </div>
        </section>
      ) : null}

      {report.fit.length > 0 ? (
        <div className="grid gap-4 md:grid-cols-2">
          {report.fit.map((fit) => (
            <FitCard
              key={fit.variantId}
              fit={fit}
              productName={fit.productName}
              evidenceById={evidenceById}
              currentFeedback={
                feedback.find((f) => f.productId === fit.productId)?.action
              }
              onFeedback={onFeedback}
              isSubmittingFeedback={isSubmittingFeedback}
            />
          ))}
        </div>
      ) : null}

      {orderedBlocks.map((block, blockIdx) => {
        if (
          block.type === "notice" ||
          block.type === "verdict" ||
          block.type === "fit"
        ) {
          return null
        }
        if (block.type === "needs_check") {
          return (
            <NeedsCheckList
              key={`block-needs-check-${blockIdx}`}
              items={block.items}
            />
          )
        }
        if (block.type === "conflict") {
          return (
            <Alert key={`block-conflict-${blockIdx}`}>
              <AlertTriangleIcon aria-hidden="true" />
              <AlertTitle>{block.label}</AlertTitle>
              <AlertDescription>
                Claimed: {block.claimed} · Measured: {block.measured}
              </AlertDescription>
            </Alert>
          )
        }
        if (block.type === "followups") {
          if (block.suggestions.length === 0) {
            return null
          }
          return (
            <section
              key={`block-followups-${blockIdx}`}
              className="flex flex-col gap-2"
            >
              <h3 className="text-sm font-semibold tracking-tight text-foreground">
                Suggested follow-ups
              </h3>
              {onFollowUp ? (
                <div className="flex flex-wrap gap-2">
                  {block.suggestions.map((suggestion, sIdx) => (
                    <Button
                      key={`followup-${sIdx}`}
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={isFollowingUp}
                      onClick={() => onFollowUp(suggestion)}
                    >
                      {suggestion}
                    </Button>
                  ))}
                </div>
              ) : (
                <ul className="flex flex-col gap-1 text-sm text-muted-foreground">
                  {block.suggestions.map((suggestion, sIdx) => (
                    <li key={`followup-${sIdx}`}>• {suggestion}</li>
                  ))}
                </ul>
              )}
            </section>
          )
        }

        const title = block.title ?? block.type.toUpperCase()
        const body = block.body ?? ""
        const allClaimsUnverified =
          block.claims.length > 0 &&
          block.claims.every(
            (c) => c.support === "UNVERIFIED" || c.evidenceIds.length === 0
          )
        const isBlockUnverified =
          body === MESSAGES.common.unverified &&
          (block.claims.length === 0 || allClaimsUnverified)

        return (
          <section
            key={`block-${block.type}-${blockIdx}`}
            className="flex flex-col gap-3"
          >
            <h3 className="text-base font-semibold tracking-tight text-foreground">
              {title}
            </h3>
            {isBlockUnverified ? (
              <UnverifiedNote />
            ) : (
              <>
                {body ? <MarkdownContent content={body} /> : null}
                {block.claims.length > 0 ? (
                  <ul className="flex flex-col gap-2.5 border-l-2 border-border/70 pl-3.5">
                    {block.claims.map((claim, idx) => {
                      const isUnverified =
                        claim.support === "UNVERIFIED" ||
                        claim.evidenceIds.length === 0
                      return (
                        <li
                          key={`block-${blockIdx}-claim-${idx}`}
                          className="flex flex-col gap-1.5 text-sm"
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <ClaimKindBadge kind={claim.claimKind} />
                            {isUnverified &&
                            claim.text === MESSAGES.common.unverified ? (
                              <UnverifiedNote />
                            ) : (
                              <span className="text-foreground">
                                <PriceTokenText
                                  text={claim.text}
                                  priceSnapshot={report.priceSnapshot}
                                />
                              </span>
                            )}
                          </div>
                          {isUnverified ? (
                            claim.text === MESSAGES.common.unverified ? null : (
                              <UnverifiedNote />
                            )
                          ) : (
                            <div className="flex flex-wrap gap-1.5">
                              {claim.evidenceIds.map((evId) => {
                                const ev = evidenceById.get(evId)
                                return ev ? (
                                  <EvidenceChip key={evId} item={ev} />
                                ) : null
                              })}
                            </div>
                          )}
                        </li>
                      )
                    })}
                  </ul>
                ) : null}
              </>
            )}
          </section>
        )
      })}

      {mappedSources.length > 0 ? (
        <Trace className="w-full">
          <TraceCollapsible>
            <TraceCollapsibleTrigger>
              <TraceLine>
                <TraceIcon>
                  <GlobeIcon aria-hidden="true" />
                </TraceIcon>
                <TraceTitle>
                  Used {mappedSources.length}{" "}
                  {mappedSources.length === 1 ? "source" : "sources"}
                </TraceTitle>
              </TraceLine>
            </TraceCollapsibleTrigger>
            <TraceCollapsibleContent className="pt-2">
              <SourceList sources={mappedSources} />
            </TraceCollapsibleContent>
          </TraceCollapsible>
        </Trace>
      ) : null}
    </div>
  )
}
