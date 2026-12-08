"use client"

import { useState } from "react"
import Link from "next/link"
import type { NotificationChannel } from "@buywise/dtos"
import type {
  ActionProposalDto,
  CancelResearchActionDto,
  ConfirmResearchActionDto,
} from "@buywise/dtos/research"
import { Alert, AlertDescription } from "@workspace/ui/components/alert"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import {
  Card,
  CardAction,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card"
import { Checkbox } from "@workspace/ui/components/checkbox"
import {
  Field,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@workspace/ui/components/field"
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
  readonly isSuperseded?: boolean
  readonly isSubmittingFollowUp?: boolean
  readonly isConfirming?: boolean
  readonly isCancelling?: boolean
  readonly confirmError?: unknown
  readonly onSubmitFollowUp?: (content: string) => void
  readonly onConfirm?: (payload: ConfirmResearchActionDto) => void
  readonly onCancel?: (payload: CancelResearchActionDto) => void
}

const CLARIFICATION_LABELS: Record<string, string> = {
  target_price: "Target price",
  percent_drop: "Price drop",
  enable_notification_channels: "Notifications",
  seller_scope: "Store",
  target_product: "Product",
  product_url: "Product URL",
  preference_channels: "Preferences",
  compare_products: "Compare",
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
      const label = CLARIFICATION_LABELS[q.key] ?? q.question
      parts.push(`${label}: ${text}`)
    }
  }
  if (parts.length === 0) {
    return proposal.summary
  }
  return parts.join(" · ")
}

export function ResearchActionCard({
  sessionId,
  messageId,
  proposal,
  isAnonymous = false,
  isSuperseded = false,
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
      <Card size="sm">
        <CardHeader>
          <CardTitle>{proposal.summary}</CardTitle>
          <CardAction>
            <Badge variant="secondary">
              <CheckCircle2Icon data-icon="inline-start" aria-hidden="true" />
              <span>Completed</span>
            </Badge>
          </CardAction>
        </CardHeader>
        {proposal.resultUrl ? (
          <CardFooter>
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
      <Card size="sm">
        <CardHeader>
          <CardTitle>{proposal.summary}</CardTitle>
          <CardAction>
            <Badge variant="outline">
              <XCircleIcon data-icon="inline-start" aria-hidden="true" />
              <span>Cancelled</span>
            </Badge>
          </CardAction>
        </CardHeader>
      </Card>
    )
  }

  if (
    isSuperseded &&
    (proposal.status === "NEEDS_INPUT" ||
      proposal.status === "READY_TO_CONFIRM")
  ) {
    return (
      <Card size="sm">
        <CardHeader>
          <CardTitle>{proposal.summary}</CardTitle>
          <CardAction>
            <Badge variant="outline">
              {proposal.status === "NEEDS_INPUT" ? "Answered" : "Superseded"}
            </Badge>
          </CardAction>
        </CardHeader>
      </Card>
    )
  }

  if (proposal.status === "NEEDS_INPUT") {
    const questions = proposal.clarifications
    return (
      <Card size="sm">
        <CardHeader>
          <CardTitle>{proposal.summary}</CardTitle>
          <CardAction>
            <Badge variant="outline">Details needed</Badge>
          </CardAction>
        </CardHeader>
        <CardContent>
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
                  <QuestionnaireTitle>{q.question}</QuestionnaireTitle>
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
              <QuestionnaireActions>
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
      <div className="flex flex-col gap-3">
        <Card size="sm">
          <CardHeader>
            <CardTitle>{proposal.summary}</CardTitle>
            <CardAction>
              <Badge variant="outline">Account required</Badge>
            </CardAction>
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

  const inAppId = `action-inapp-${proposal.actionId}`
  const emailId = `action-email-${proposal.actionId}`

  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle>{proposal.summary}</CardTitle>
        <CardAction>
          <Badge variant="secondary">Ready to confirm</Badge>
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {proposal.preferencePatch ? (
          <Alert variant="info">
            <SlidersHorizontalIcon aria-hidden="true" />
            <AlertDescription>
              Your account preferences will be saved first before running this
              action.
            </AlertDescription>
          </Alert>
        ) : null}

        {proposal.action.type === "CREATE_PRICE_ALERT" ? (
          <FieldGroup>
            <Field>
              <FieldLabel>Online platform</FieldLabel>
              <p className="text-sm text-muted-foreground">
                {proposal.action.sellerNames.length > 0
                  ? proposal.action.sellerNames.join(", ")
                  : "Any verified store"}
              </p>
            </Field>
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
            <FieldSet>
              <FieldLegend variant="label">Delivery channels</FieldLegend>
              <FieldGroup data-slot="checkbox-group">
                <Field orientation="horizontal">
                  <Checkbox
                    id={inAppId}
                    checked={useInApp}
                    onCheckedChange={(v) => setUseInApp(Boolean(v))}
                  />
                  <FieldLabel htmlFor={inAppId}>In-app inbox</FieldLabel>
                </Field>
                <Field orientation="horizontal">
                  <Checkbox
                    id={emailId}
                    checked={useEmail}
                    onCheckedChange={(v) => setUseEmail(Boolean(v))}
                  />
                  <FieldLabel htmlFor={emailId}>Email</FieldLabel>
                </Field>
              </FieldGroup>
            </FieldSet>
          </FieldGroup>
        ) : null}

        {confirmError ? <ErrorState error={confirmError} /> : null}
      </CardContent>
      <CardFooter className="gap-2">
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
