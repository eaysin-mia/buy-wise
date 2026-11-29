import * as React from "react"
import { cn } from "cn"
import {
  AlertCircleIcon,
  FileQuestionIcon,
  InboxIcon,
  RotateCwIcon,
  ShieldAlertIcon,
} from "lucide-react"

import { Button } from "@workspace/ui/components/button"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@workspace/ui/components/empty"
import { Spinner } from "@workspace/ui/components/spinner"

export type StatusStateVariant = "empty" | "error" | "not-found" | "forbidden"

const STATUS_DEFAULTS: Record<
  StatusStateVariant,
  {
    title: string
    description: string
    icon: React.ReactNode
  }
> = {
  empty: {
    title: "Nothing here yet",
    description: "There are no items to display right now.",
    icon: <InboxIcon />,
  },
  error: {
    title: "Something went wrong",
    description: "An unexpected error occurred. Please try again.",
    icon: <AlertCircleIcon />,
  },
  "not-found": {
    title: "Page not found",
    description:
      "The resource you are looking for does not exist or was moved.",
    icon: <FileQuestionIcon />,
  },
  forbidden: {
    title: "Access denied",
    description: "You do not have permission to view this resource.",
    icon: <ShieldAlertIcon />,
  },
}

export interface StatusStateProps extends Omit<
  React.ComponentProps<typeof Empty>,
  "title"
> {
  variant?: StatusStateVariant
  title?: React.ReactNode
  description?: React.ReactNode
  icon?: React.ReactNode
  action?: React.ReactNode
  onRetry?: () => void
  retryLabel?: string
  isRetrying?: boolean
}

function StatusState({
  variant = "empty",
  title,
  description,
  icon,
  action,
  onRetry,
  retryLabel = "Try again",
  isRetrying = false,
  className,
  children,
  ...props
}: StatusStateProps) {
  const defaults = STATUS_DEFAULTS[variant]
  const resolvedTitle = title ?? defaults.title
  const resolvedDescription = description ?? defaults.description
  const resolvedIcon = icon ?? defaults.icon

  return (
    <Empty
      data-slot="status-state"
      data-variant={variant}
      className={cn("border border-border/60", className)}
      {...props}
    >
      <EmptyHeader>
        <EmptyMedia
          variant="icon"
          className={cn(
            variant === "error" && "bg-destructive/10 text-destructive",
            variant === "forbidden" && "bg-warning/15 text-warning"
          )}
        >
          {resolvedIcon}
        </EmptyMedia>
        <EmptyTitle>{resolvedTitle}</EmptyTitle>
        {resolvedDescription && (
          <EmptyDescription>{resolvedDescription}</EmptyDescription>
        )}
      </EmptyHeader>

      {(action || onRetry || children) && (
        <EmptyContent>
          {(action || onRetry) && (
            <div className="flex flex-wrap items-center justify-center gap-2">
              {onRetry && (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={isRetrying}
                  onClick={onRetry}
                >
                  {isRetrying ? (
                    <Spinner data-icon="inline-start" />
                  ) : (
                    <RotateCwIcon data-icon="inline-start" />
                  )}
                  {retryLabel}
                </Button>
              )}
              {action}
            </div>
          )}
          {children}
        </EmptyContent>
      )}
    </Empty>
  )
}

export { StatusState }
