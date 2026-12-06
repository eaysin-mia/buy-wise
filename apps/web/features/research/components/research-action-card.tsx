"use client"

import { useState } from "react"
import Link from "next/link"
import type { NotificationChannel } from "@buywise/dtos"
import type {
  ActionProposalDto,
  CancelResearchActionDto,
  ConfirmResearchActionDto,
} from "@buywise/dtos/research"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card"
import { Checkbox } from "@workspace/ui/components/checkbox"
import { Field, FieldGroup, FieldLabel } from "@workspace/ui/components/field"
import { Input } from "@workspace/ui/components/input"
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
  QuestionnaireSubmit,
  QuestionnaireTitle,
} from "@workspace/ui/components/questionnaire"
import { Spinner } from "@workspace/ui/components/spinner"
import {
  ArrowRightIcon,
  CheckCircle2Icon,
  SlidersHorizontalIcon,
  XCircleIcon,
} from "lucide-react"

import { ErrorState } from "@/components/state-feedback"
import { APP_ROUTES } from "@/constants/app-routes"
import { GuestUpgradePrompt } from "@/features/research/components/guest-upgrade-prompt"

export interface ResearchActionCardProps {
  readonly sessionId: string
  readonly messageId: string
  readonly proposal: ActionProposalDto
  readonly isAnonymous?: boolean
  readonly isSubmittingFollowUp?: boolean
  readonly isConfirming?: boolean
  readonly isCancelling?: boolean
  readonly confirmError?: unknown
  readonly onSubmitFollowUp?: (content: string) => void
  readonly onConfirm?: (payload: ConfirmResearchActionDto) => void
  readonly onCancel?: (payload: CancelResearchActionDto) => void
}

function formatActionFollowUpAnswers(
  proposal: ActionProposalDto,
  answers: Record<string, string | string[]>
): string {
  const parts: string[] = []
  for (const q of proposal.clarifications) {
    const raw = answers[q.key]
    const text = Array.isArray(raw) ? raw.join(", ") : (raw ?? "").trim()
    if (text) {
      parts.push(`${q.key}: ${text}`)
    }
  }
  if (parts.length === 0) {
    return proposal.summary
  }
  return `For "${proposal.summary}": ${parts.join("; ")}`
}

export function ResearchActionCard({
  sessionId,
  messageId,
  proposal,
  isAnonymous = false,
  isSubmittingFollowUp = false,
  isConfirming = false,
  isCancelling = false,
  confirmError,
  onSubmitFollowUp,
  onConfirm,
  onCancel,
}: ResearchActionCardProps) {
  const initialMajor =
    proposal.action.type === "CREATE_PRICE_ALERT" &&
    proposal.action.targetPriceMinor
      ? String(Math.round(proposal.action.targetPriceMinor / 100))
      : ""
  const initialChannels: NotificationChannel[] =
    proposal.action.type === "CREATE_PRICE_ALERT"
      ? proposal.action.channels
      : ["IN_APP", "EMAIL"]

  const [targetMajor, setTargetMajor] = useState(initialMajor)
  const [useInApp, setUseInApp] = useState(initialChannels.includes("IN_APP"))
  const [useEmail, setUseEmail] = useState(initialChannels.includes("EMAIL"))

  if (proposal.status === "EXECUTED") {
    return (
      <Card className="border-border/70 bg-muted/30">
        <CardHeader className="flex-row items-center justify-between gap-2 py-3">
          <div className="flex items-center gap-2">
            <CheckCircle2Icon
              className="size-4 text-positive"
              aria-hidden="true"
            />
            <CardTitle className="text-sm font-medium">
              {proposal.summary}
            </CardTitle>
          </div>
          <Badge variant="secondary">Completed</Badge>
        </CardHeader>
        {proposal.resultUrl ? (
          <CardFooter className="pt-0 pb-3">
            <Button
              size="xs"
              variant="outline"
              render={<Link href={proposal.resultUrl} />}
              nativeButton={false}
            >
              <span>Open</span>
              <ArrowRightIcon data-icon="inline-end" aria-hidden="true" />
            </Button>
          </CardFooter>
        ) : null}
      </Card>
    )
  }

  if (proposal.status === "CANCELLED") {
    return (
      <Card className="border-border/60 bg-muted/20">
        <CardHeader className="flex-row items-center justify-between gap-2 py-3">
          <div className="flex items-center gap-2 text-muted-foreground">
            <XCircleIcon className="size-4" aria-hidden="true" />
            <CardTitle className="text-sm font-normal">
              {proposal.summary}
            </CardTitle>
          </div>
          <Badge variant="outline">Cancelled</Badge>
        </CardHeader>
      </Card>
    )
  }

  if (proposal.status === "NEEDS_INPUT") {
    const questions = proposal.clarifications
    return (
      <Card className="border-border/80">
        <CardHeader className="flex-row items-center justify-between gap-2 pb-2">
          <CardTitle className="text-sm font-medium">
            {proposal.summary}
          </CardTitle>
          <Badge variant="outline">Details needed</Badge>
        </CardHeader>
        <CardContent className="pt-0">
          {questions.length > 0 ? (
            <Questionnaire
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
                onSubmitFollowUp?.(
                  formatActionFollowUpAnswers(proposal, answers)
                )
              }}
            >
              {questions.map((q) => (
                <QuestionnaireItem key={q.key} name={q.key} required>
                  <QuestionnaireTitle className="text-sm font-medium">
                    {q.question}
                  </QuestionnaireTitle>
                  <QuestionnaireChoices>
                    {q.options.map((opt) => (
                      <QuestionnaireChoice key={opt} value={opt}>
                        {opt}
                      </QuestionnaireChoice>
                    ))}
                    <QuestionnaireInput
                      aria-label="Your answer"
                      placeholder={
                        q.key === "product_url"
                          ? "Paste retailer product URL (https://...)"
                          : "Type your answer..."
                      }
                    />
                  </QuestionnaireChoices>
                  <QuestionnaireError />
                </QuestionnaireItem>
              ))}
              <QuestionnaireActions className="pt-2">
                {questions.length > 1 ? <QuestionnairePrevious /> : null}
                {questions.length > 1 ? <QuestionnaireNext /> : null}
                <QuestionnaireSubmit disabled={isSubmittingFollowUp}>
                  {isSubmittingFollowUp ? (
                    <Spinner data-icon="inline-start" />
                  ) : null}
                  <span>Continue</span>
                </QuestionnaireSubmit>
                {onCancel ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={isCancelling}
                    onClick={() =>
                      onCancel({ messageId, actionId: proposal.actionId })
                    }
                  >
                    Cancel
                  </Button>
                ) : null}
              </QuestionnaireActions>
            </Questionnaire>
          ) : null}
        </CardContent>
      </Card>
    )
  }

  if (proposal.requiresAccount && isAnonymous) {
    return (
      <div className="flex flex-col gap-2">
        <Card className="border-border/80">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">
              {proposal.summary}
            </CardTitle>
          </CardHeader>
        </Card>
        <GuestUpgradePrompt
          redirectTo={APP_ROUTES.RESEARCH_SESSION(sessionId)}
        />
      </div>
    )
  }

  const handleConfirm = () => {
    const channels: NotificationChannel[] = []
    if (useInApp) channels.push("IN_APP")
    if (useEmail) channels.push("EMAIL")
    if (channels.length === 0) channels.push("IN_APP")

    const parsedMajor = Number(targetMajor)
    const targetPriceMinor =
      proposal.action.type === "CREATE_PRICE_ALERT" &&
      Number.isFinite(parsedMajor) &&
      parsedMajor > 0
        ? Math.round(parsedMajor * 100)
        : undefined

    onConfirm?.({
      messageId,
      actionId: proposal.actionId,
      ...(proposal.preferencePatch
        ? { preferencePatch: proposal.preferencePatch }
        : {}),
      ...(proposal.action.type === "CREATE_PRICE_ALERT"
        ? {
            actionOverrides: {
              ...(targetPriceMinor !== undefined ? { targetPriceMinor } : {}),
              channels,
            },
          }
        : {}),
    })
  }

  return (
    <Card className="border-border/80">
      <CardHeader className="flex-row items-center justify-between gap-2 pb-2">
        <CardTitle className="text-sm font-medium">
          {proposal.summary}
        </CardTitle>
        <Badge variant="secondary">Ready to confirm</Badge>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 pt-0">
        {proposal.preferencePatch ? (
          <div className="flex items-center gap-2 rounded-md border border-border/60 bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
            <SlidersHorizontalIcon
              className="size-3.5 shrink-0"
              aria-hidden="true"
            />
            <span>
              Your account preferences will be saved first before running this
              action.
            </span>
          </div>
        ) : null}

        {proposal.action.type === "CREATE_PRICE_ALERT" ? (
          <FieldGroup>
            {proposal.action.alertType === "TARGET_PRICE" ? (
              <Field>
                <FieldLabel htmlFor={`action-target-${proposal.actionId}`}>
                  Target price ({proposal.action.currency})
                </FieldLabel>
                <Input
                  id={`action-target-${proposal.actionId}`}
                  type="number"
                  min="1"
                  value={targetMajor}
                  onChange={(e) => setTargetMajor(e.target.value)}
                />
              </Field>
            ) : null}
            <Field>
              <FieldLabel>Delivery channels</FieldLabel>
              <div className="flex flex-wrap gap-4">
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={useInApp}
                    onCheckedChange={(v) => setUseInApp(Boolean(v))}
                  />
                  <span>In-app inbox</span>
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={useEmail}
                    onCheckedChange={(v) => setUseEmail(Boolean(v))}
                  />
                  <span>Email</span>
                </label>
              </div>
            </Field>
          </FieldGroup>
        ) : null}

        {confirmError ? <ErrorState error={confirmError} /> : null}
      </CardContent>
      <CardFooter className="gap-2 pt-0">
        <Button
          type="button"
          size="sm"
          disabled={isConfirming || isCancelling}
          onClick={handleConfirm}
        >
          {isConfirming ? <Spinner data-icon="inline-start" /> : null}
          <span>Confirm &amp; Run</span>
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={isConfirming || isCancelling}
          onClick={() => onCancel?.({ messageId, actionId: proposal.actionId })}
        >
          {isCancelling ? <Spinner data-icon="inline-start" /> : null}
          <span>Cancel</span>
        </Button>
      </CardFooter>
    </Card>
  )
}
