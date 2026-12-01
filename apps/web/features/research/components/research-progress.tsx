"use client"

import { useState } from "react"
import type {
  ResearchSessionDto,
  ResearchStage,
  StageStatus,
} from "@buywise/dtos/research"
import { Button } from "@workspace/ui/components/button"
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card"
import { Field, FieldGroup, FieldLabel } from "@workspace/ui/components/field"
import { Skeleton } from "@workspace/ui/components/skeleton"
import { Spinner } from "@workspace/ui/components/spinner"
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@workspace/ui/components/toggle-group"
import { Trace, TraceIcon, TraceLine } from "@workspace/ui/components/trace"
import {
  AlertCircleIcon,
  CheckCircle2Icon,
  CircleDashedIcon,
  MinusCircleIcon,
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

export interface ResearchProgressProps {
  readonly session: ResearchSessionDto
  readonly onCancel?: () => void
  readonly isCancelling?: boolean
  readonly onClarify?: (payload: {
    readonly answers: Record<string, string>
    readonly skip: boolean
  }) => void
  readonly isClarifying?: boolean
}

export function ResearchProgress({
  session,
  onCancel,
  isCancelling = false,
  onClarify,
  isClarifying = false,
}: ResearchProgressProps) {
  const [answers, setAnswers] = useState<Record<string, string>>({})

  if (session.status === "NEEDS_CLARIFICATION" && session.clarifications) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>{MESSAGES.research.clarificationTitle}</CardTitle>
          <CardDescription>
            {MESSAGES.research.clarificationSubtitle}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <FieldGroup>
            {session.clarifications.map((question) => (
              <Field key={question.key}>
                <FieldLabel>{question.question}</FieldLabel>
                <ToggleGroup
                  value={answers[question.key] ? [answers[question.key]!] : []}
                  onValueChange={(next) => {
                    const picked = next[0]
                    setAnswers((prev) => {
                      const copy = { ...prev }
                      if (picked) {
                        copy[question.key] = picked
                      } else {
                        delete copy[question.key]
                      }
                      return copy
                    })
                  }}
                  className="flex flex-wrap justify-start gap-2"
                >
                  {question.options.map((opt) => (
                    <ToggleGroupItem
                      key={opt}
                      value={opt}
                      className="min-h-11 px-3"
                    >
                      {opt}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
              </Field>
            ))}
          </FieldGroup>
        </CardContent>
        <CardFooter className="flex flex-wrap justify-end gap-2">
          <Button
            type="button"
            variant="ghost"
            className="min-h-11"
            disabled={isClarifying}
            onClick={() => onClarify?.({ answers: {}, skip: true })}
          >
            {MESSAGES.common.skip}
          </Button>
          <Button
            type="button"
            className="min-h-11"
            disabled={isClarifying}
            onClick={() => onClarify?.({ answers, skip: false })}
          >
            {isClarifying ? <Spinner data-icon="inline-start" /> : null}
            <span>{MESSAGES.common.submit}</span>
          </Button>
        </CardFooter>
      </Card>
    )
  }

  const isQueuedSkeleton =
    session.status === "QUEUED" &&
    session.stages.every((s) => s.status === "PENDING")

  return (
    <Card aria-live="polite">
      <CardHeader>
        <CardTitle>{session.rawInput}</CardTitle>
        <CardDescription>
          Status: {session.status.replaceAll("_", " ")}
        </CardDescription>
        {onCancel &&
        (session.status === "QUEUED" || session.status === "RUNNING") ? (
          <CardAction>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-h-11"
              disabled={isCancelling}
              onClick={onCancel}
            >
              {isCancelling ? <Spinner data-icon="inline-start" /> : null}
              <span>{MESSAGES.common.cancel}</span>
            </Button>
          </CardAction>
        ) : null}
      </CardHeader>
      <CardContent>
        <Trace>
          {session.stages.map((stage) => (
            <TraceLine key={stage.key} status={toTraceStatus(stage.status)}>
              <TraceIcon>
                <StageStatusIcon status={stage.status} />
              </TraceIcon>
              <span className="flex items-center gap-2">
                <span>{STAGE_LABELS[stage.key]}</span>
                {isQueuedSkeleton ? <Skeleton className="h-3 w-20" /> : null}
              </span>
            </TraceLine>
          ))}
        </Trace>
      </CardContent>
    </Card>
  )
}
