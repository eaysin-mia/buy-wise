"use client"

import { useEffect, useState, type ReactNode } from "react"
import { ErrorCode } from "@buywise/dtos"
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/alert"
import { Button } from "@workspace/ui/components/button"
import { StatusState } from "@workspace/ui/components/status-state"
import { ClockIcon } from "lucide-react"

import { MESSAGES } from "@/constants/messages"
import { ApiError } from "@/lib/api-errors"

export interface EmptyStateProps {
  readonly title: string
  readonly description: string
  readonly action?: ReactNode
  readonly className?: string
}

export function EmptyState({
  title,
  description,
  action,
  className,
}: EmptyStateProps) {
  return (
    <StatusState
      variant="empty"
      title={title}
      description={description}
      action={action}
      className={className}
    />
  )
}

export interface ErrorStateProps {
  readonly error?: unknown
  readonly title?: string
  readonly description?: string
  readonly onRetry?: () => void
  readonly isRetrying?: boolean
  readonly className?: string
}

export function ErrorState({
  error,
  title = "Something went wrong",
  description,
  onRetry,
  isRetrying = false,
  className,
}: ErrorStateProps) {
  if (error instanceof ApiError && error.statusCode === 429) {
    const isUpstreamCapacity = error.code === ErrorCode.AI_PROVIDER_ERROR
    return (
      <RateLimitedState
        title={
          isUpstreamCapacity
            ? MESSAGES.research.aiCapacityTitle
            : MESSAGES.research.rateLimitedTitle
        }
        message={
          isUpstreamCapacity
            ? MESSAGES.research.aiCapacityDefault
            : error.message
        }
        retryAfterSeconds={error.retryAfterSeconds}
        onRetry={onRetry}
        isRetrying={isRetrying}
        className={className}
      />
    )
  }

  const resolvedDescription =
    description ??
    (error instanceof Error ? error.message : "Please try again in a moment.")

  return (
    <StatusState
      variant="error"
      title={title}
      description={resolvedDescription}
      onRetry={onRetry}
      isRetrying={isRetrying}
      className={className}
    />
  )
}

export interface RateLimitedStateProps {
  readonly title?: string
  readonly message?: string
  readonly retryAfterSeconds?: number
  readonly onRetry?: () => void
  readonly isRetrying?: boolean
  readonly className?: string
}

function formatCooldown(seconds: number): string {
  if (seconds < 60) return `${seconds}s`
  const mins = Math.floor(seconds / 60)
  const secs = seconds % 60
  return secs > 0 ? `${mins}m ${secs}s` : `${mins}m`
}

export function RateLimitedState({
  title = MESSAGES.research.rateLimitedTitle,
  message = MESSAGES.research.rateLimitedDefault,
  retryAfterSeconds,
  onRetry,
  isRetrying = false,
  className,
}: RateLimitedStateProps) {
  const [remainingSeconds, setRemainingSeconds] = useState(
    retryAfterSeconds ?? 0
  )

  useEffect(() => {
    setRemainingSeconds(retryAfterSeconds ?? 0)
  }, [retryAfterSeconds])

  useEffect(() => {
    if (remainingSeconds <= 0) return
    const timer = window.setInterval(() => {
      setRemainingSeconds((prev) => (prev <= 1 ? 0 : prev - 1))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [remainingSeconds])

  const isCoolingDown = remainingSeconds > 0

  return (
    <Alert className={className}>
      <ClockIcon aria-hidden="true" />
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription className="flex flex-col gap-3">
        <span>
          {message}
          {isCoolingDown
            ? ` Try again in ${formatCooldown(remainingSeconds)}.`
            : ""}
        </span>
        {onRetry ? (
          <div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isCoolingDown || isRetrying}
              onClick={onRetry}
            >
              {isCoolingDown
                ? `Wait ${formatCooldown(remainingSeconds)}`
                : isRetrying
                  ? MESSAGES.common.loading
                  : MESSAGES.common.retry}
            </Button>
          </div>
        ) : null}
      </AlertDescription>
    </Alert>
  )
}
