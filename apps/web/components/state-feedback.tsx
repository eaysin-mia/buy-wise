"use client"

import type { ReactNode } from "react"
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
    return (
      <RateLimitedState
        message={error.message}
        onRetry={onRetry}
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
  readonly message?: string
  readonly retryAfterSeconds?: number
  readonly onRetry?: () => void
  readonly className?: string
}

export function RateLimitedState({
  message = MESSAGES.research.rateLimitedDefault,
  retryAfterSeconds,
  onRetry,
  className,
}: RateLimitedStateProps) {
  return (
    <Alert className={className}>
      <ClockIcon aria-hidden="true" />
      <AlertTitle>{MESSAGES.research.rateLimitedTitle}</AlertTitle>
      <AlertDescription className="flex flex-col gap-3">
        <span>
          {message}
          {retryAfterSeconds ? ` Try again in ${retryAfterSeconds}s.` : ""}
        </span>
        {onRetry ? (
          <div>
            <Button type="button" variant="outline" size="sm" onClick={onRetry}>
              {MESSAGES.common.retry}
            </Button>
          </div>
        ) : null}
      </AlertDescription>
    </Alert>
  )
}
