"use client"

import { useEffect, useState } from "react"
import type {
  ResearchSessionDto,
  ResearchStage,
  StageStatus,
} from "@buywise/dtos/research"
import { Button } from "@workspace/ui/components/button"
import {
  Questionnaire,
  QuestionnaireActions,
  QuestionnaireChoice,
  QuestionnaireChoices,
  QuestionnaireError,
  QuestionnaireInput,
  QuestionnaireItem,
  QuestionnaireNext,
  QuestionnairePrevious,
  QuestionnaireProgress,
  QuestionnaireSubmit,
  QuestionnaireTitle,
} from "@workspace/ui/components/questionnaire"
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
  AlertCircleIcon,
  CheckCircle2Icon,
  CircleDashedIcon,
  ListChecksIcon,
  MinusCircleIcon,
  SkipForwardIcon,
} from "lucide-react"

import { MESSAGES } from "@/constants/messages"

const STAGE_LABELS: Record<ResearchStage, string> = {
  IDENTIFY_PRODUCT: "Identifying products",
  FIND_SELLERS: "Finding verified sellers",
  COLLECT_PRICES: "Collecting current prices",
  COLLECT_SPECS: "Gathering specifications",
  COLLECT_REVIEWS: "Collecting customer & review intelligence",
  COLLECT_COMMUNITY: "Checking community feedback",
  FIND_ALTERNATIVES: "Comparing alternatives",
  ANALYZE: "Analyzing evidence & trade-offs",
  BUILD_REPORT: "Building cited buying report",
}

function resolveSessionSubject(session: ResearchSessionDto): string {
  const names = session.intent.productNames.map((n) => n.trim()).filter(Boolean)
  if (names.length === 1 && names[0]) {
    return names[0].slice(0, 60)
  }
  if (names.length > 1) {
    return names.slice(0, 2).join(" vs ").slice(0, 70)
  }
  if (session.intent.categoryText?.trim()) {
    return session.intent.categoryText.trim().slice(0, 50)
  }
  const raw = session.rawInput.trim()
  return raw.length > 48 ? `${raw.slice(0, 45)}…` : raw
}

function getDynamicStageLabel(
  key: ResearchStage,
  session: ResearchSessionDto
): string {
  const subject = resolveSessionSubject(session)
  if (!subject) {
    return STAGE_LABELS[key]
  }
  switch (key) {
    case "IDENTIFY_PRODUCT":
      return session.mode === "COMPARE"
        ? `Resolving ${subject}`
        : `Identifying ${subject}`
    case "FIND_SELLERS":
      return `Finding verified sellers for ${subject}`
    case "COLLECT_PRICES":
      return `Collecting live prices for ${subject}`
    case "COLLECT_SPECS":
      return `Gathering specifications for ${subject}`
    case "COLLECT_REVIEWS":
      return `Collecting reviews for ${subject}`
    case "COLLECT_COMMUNITY":
      return `Checking community feedback on ${subject}`
    case "FIND_ALTERNATIVES":
      return `Finding alternatives to ${subject}`
    case "ANALYZE":
      return `Analyzing evidence & trade-offs for ${subject}`
    case "BUILD_REPORT":
      return `Building cited report for ${subject}`
  }
}

function toTraceStatus(
  status: StageStatus
): "running" | "error" | "pending" | undefined {
  switch (status) {
    case "RUNNING":
      return "running"
    case "FAILED":
      return "error"
    case "PENDING":
    case "SKIPPED":
      return "pending"
    case "DONE":
      return undefined
  }
}

function StageStatusIcon({ status }: { readonly status: StageStatus }) {
  switch (status) {
    case "DONE":
      return <CheckCircle2Icon className="text-positive" aria-hidden="true" />
    case "RUNNING":
      return <Spinner />
    case "FAILED":
      return <AlertCircleIcon aria-hidden="true" />
    case "SKIPPED":
      return <MinusCircleIcon aria-hidden="true" />
    case "PENDING":
      return <CircleDashedIcon aria-hidden="true" />
  }
}

export interface ResearchClarificationCardProps {
  readonly session: ResearchSessionDto
  readonly onClarify?: (payload: {
    readonly answers: Record<string, string>
    readonly skip: boolean
  }) => void
  readonly isClarifying?: boolean
}

export function ResearchClarificationCard({
  session,
  onClarify,
  isClarifying = false,
}: ResearchClarificationCardProps) {
  const questions = session.clarifications ?? []
  if (questions.length === 0) {
    return null
  }

  return (
    <div className="rounded-2xl border border-border bg-card p-5 text-sm text-card-foreground shadow-sm">
      <Questionnaire
        key={session.id}
        defaultItem={questions[0]?.key}
        items={questions.map((q) => ({
          choices: q.options.map((opt) => ({ value: opt })),
          name: q.key,
          required: true,
        }))}
        onSubmit={(event) => {
          event.preventDefault()
          const formData = new FormData(event.currentTarget)
          const answers: Record<string, string> = {}
          for (const q of questions) {
            const val = String(formData.get(q.key) ?? "").trim()
            if (val) {
              answers[q.key] = val
            }
          }
          onClarify?.({ answers, skip: false })
        }}
      >
        <div className="flex items-center justify-between gap-2 pb-1">
          {questions.length > 1 ? (
            <QuestionnaireProgress />
          ) : (
            <span className="text-xs font-medium text-muted-foreground">
              {MESSAGES.research.clarificationTitle}
            </span>
          )}
          <Button
            type="button"
            variant="ghost"
            size="xs"
            className="text-xs text-muted-foreground hover:text-foreground"
            disabled={isClarifying}
            onClick={() => onClarify?.({ answers: {}, skip: true })}
          >
            <SkipForwardIcon data-icon="inline-start" aria-hidden="true" />
            Skip questions
          </Button>
        </div>

        {questions.map((question) => (
          <QuestionnaireItem key={question.key} name={question.key} required>
            <QuestionnaireTitle className="text-base font-semibold">
              {question.question}
            </QuestionnaireTitle>
            <QuestionnaireChoices>
              {question.options.map((opt) => (
                <QuestionnaireChoice key={opt} value={opt}>
                  {opt}
                </QuestionnaireChoice>
              ))}
              <QuestionnaireInput
                aria-label="Another answer"
                placeholder="Type another answer..."
              />
            </QuestionnaireChoices>
            <QuestionnaireError />
          </QuestionnaireItem>
        ))}

        <QuestionnaireActions className="pt-1">
          {questions.length > 1 ? <QuestionnairePrevious /> : null}
          {questions.length > 1 ? <QuestionnaireNext /> : null}
          <QuestionnaireSubmit disabled={isClarifying}>
            {isClarifying ? <Spinner data-icon="inline-start" /> : null}
            <span>{MESSAGES.common.submit}</span>
          </QuestionnaireSubmit>
        </QuestionnaireActions>
      </Questionnaire>
    </div>
  )
}

export interface ResearchProgressProps {
  readonly session: ResearchSessionDto
  readonly onCancel?: () => void
  readonly isCancelling?: boolean
}

export function ResearchProgress({
  session,
  onCancel,
  isCancelling = false,
}: ResearchProgressProps) {
  const isActive = session.status === "QUEUED" || session.status === "RUNNING"
  const isPendingParse =
    isActive &&
    session.intent.parsedBy.provider === "system" &&
    session.intent.parsedBy.promptVersion === "pending"
  const [open, setOpen] = useState(isActive)
  useEffect(() => {
    if (!isActive) {
      setOpen(false)
    }
  }, [isActive])

  if (isPendingParse) {
    return (
      <Trace className="w-full">
        <div className="flex items-center justify-between gap-2">
          <TraceLine status="running">
            <TraceIcon>
              <Spinner />
            </TraceIcon>
            <TraceTitle>Understanding your request…</TraceTitle>
          </TraceLine>
          {onCancel ? (
            <Button
              type="button"
              variant="ghost"
              size="xs"
              className="text-xs text-muted-foreground hover:text-foreground"
              disabled={isCancelling}
              onClick={onCancel}
            >
              {isCancelling ? <Spinner data-icon="inline-start" /> : null}
              <span>{MESSAGES.common.cancel}</span>
            </Button>
          ) : null}
        </div>
      </Trace>
    )
  }

  const visibleStages = session.stages.filter((s) => s.status !== "SKIPPED")
  const hasAnyStartedStage = visibleStages.some((s) => s.status !== "PENDING")
  if (!isActive && !hasAnyStartedStage) {
    return null
  }
  const doneCount = visibleStages.filter((s) => s.status === "DONE").length
  const totalCount = visibleStages.length

  const subject = resolveSessionSubject(session)
  const summaryLabel = isActive
    ? `Researching ${subject || "verified sources"} (${doneCount}/${totalCount})`
    : session.status === "CANCELLED"
      ? "Research cancelled"
      : session.status === "FAILED"
        ? "Research failed"
        : `Researched ${totalCount} verification stages`

  return (
    <Trace className="w-full">
      <TraceCollapsible open={open} onOpenChange={setOpen}>
        <div className="flex items-center justify-between gap-2">
          <TraceCollapsibleTrigger>
            <TraceLine status={isActive ? "running" : undefined}>
              <TraceIcon>
                {isActive ? <Spinner /> : <ListChecksIcon aria-hidden="true" />}
              </TraceIcon>
              <TraceTitle>{summaryLabel}</TraceTitle>
            </TraceLine>
          </TraceCollapsibleTrigger>
          {isActive && onCancel ? (
            <Button
              type="button"
              variant="ghost"
              size="xs"
              className="text-xs text-muted-foreground hover:text-foreground"
              disabled={isCancelling}
              onClick={onCancel}
            >
              {isCancelling ? <Spinner data-icon="inline-start" /> : null}
              <span>{MESSAGES.common.cancel}</span>
            </Button>
          ) : null}
        </div>
        <TraceCollapsibleContent className="pt-2 pl-2">
          <div className="flex flex-col gap-2">
            {visibleStages.map((stage) => (
              <TraceLine key={stage.key} status={toTraceStatus(stage.status)}>
                <TraceIcon>
                  <StageStatusIcon status={stage.status} />
                </TraceIcon>
                <TraceTitle>
                  {getDynamicStageLabel(stage.key, session)}
                </TraceTitle>
              </TraceLine>
            ))}
          </div>
        </TraceCollapsibleContent>
      </TraceCollapsible>
    </Trace>
  )
}
