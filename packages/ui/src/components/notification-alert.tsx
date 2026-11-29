"use client"

import * as React from "react"
import type { VariantProps } from "class-variance-authority"
import { cn } from "cn"
import { XIcon } from "lucide-react"

import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
  alertVariants,
} from "@workspace/ui/components/alert"
import { Button } from "@workspace/ui/components/button"
import {
  Frame,
  FramePanel,
  type frameVariants,
} from "@workspace/ui/components/frame"

export type NotificationAlertVariant = NonNullable<
  VariantProps<typeof alertVariants>["variant"]
>

export type NotificationFrameVariant = NonNullable<
  VariantProps<typeof frameVariants>["variant"]
>

export type NotificationFrameSpacing = NonNullable<
  VariantProps<typeof frameVariants>["spacing"]
>

export interface NotificationAlertBaseProps extends Omit<
  React.ComponentProps<"div">,
  "title"
> {
  /** Semantic alert variant from Alert primitives. */
  variant?: NotificationAlertVariant
  /** Optional leading icon rendered in Alert's icon slot. */
  icon?: React.ReactNode
  /** Main heading text or element. */
  title?: React.ReactNode
  /** Supporting body copy or element. */
  description?: React.ReactNode
  /** Inline badge rendered next to the title (e.g. Unread / New). */
  badge?: React.ReactNode
  /** Action buttons or links rendered in AlertAction. */
  action?: React.ReactNode
  /** Shows a dismiss icon button when true. */
  dismissible?: boolean
  /** Callback when dismissed; if omitted, uncontrolled local state hides the alert. */
  onDismiss?: () => void
  /** Accessible label for the dismiss button. */
  dismissLabel?: string
}

export interface NotificationAlertProps extends NotificationAlertBaseProps {
  /** Wraps the Alert in Frame + FramePanel when true (default: true). */
  framed?: boolean
  /** Frame style variant when framed=true. */
  frameVariant?: NotificationFrameVariant
  /** Frame spacing scale when framed=true. */
  frameSpacing?: NotificationFrameSpacing
}

function getDefaultRole(
  variant: NotificationAlertVariant | undefined
): "alert" | "status" {
  return variant === "destructive" || variant === "warning" ? "alert" : "status"
}

function NotificationAlertBody({
  variant = "default",
  icon,
  title,
  description,
  badge,
  action,
  dismissible = false,
  onDismiss,
  dismissLabel = "Dismiss",
  onInternalDismiss,
  role,
  className,
  ...restProps
}: NotificationAlertBaseProps & {
  onInternalDismiss: () => void
}) {
  const hasActions = Boolean(action) || dismissible

  return (
    <Alert
      variant={variant}
      role={role ?? getDefaultRole(variant)}
      className={className}
      {...restProps}
    >
      {icon}
      {(title || badge) && (
        <AlertTitle className="flex items-center gap-2">
          {title ? <span className="truncate">{title}</span> : null}
          {badge ? <span className="shrink-0">{badge}</span> : null}
        </AlertTitle>
      )}
      {hasActions && (
        <AlertAction className="items-center">
          {action}
          {dismissible ? (
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label={dismissLabel}
              className="text-muted-foreground hover:text-foreground"
              onClick={() => {
                onDismiss?.()
                onInternalDismiss()
              }}
            >
              <XIcon className="size-3.5" />
            </Button>
          ) : null}
        </AlertAction>
      )}
      {description ? <AlertDescription>{description}</AlertDescription> : null}
    </Alert>
  )
}

export function NotificationAlert({
  framed = true,
  frameVariant = "default",
  frameSpacing = "default",
  className,
  onDismiss,
  ...props
}: NotificationAlertProps) {
  const [dismissed, setDismissed] = React.useState(false)

  if (dismissed && !onDismiss) {
    return null
  }

  const body = (
    <NotificationAlertBody
      onDismiss={onDismiss}
      onInternalDismiss={() => {
        if (!onDismiss) setDismissed(true)
      }}
      className={cn(framed && "border-0 bg-transparent shadow-none", className)}
      {...props}
    />
  )

  if (!framed) {
    return body
  }

  return (
    <Frame variant={frameVariant} spacing={frameSpacing}>
      <FramePanel className="overflow-hidden p-0!">{body}</FramePanel>
    </Frame>
  )
}

export function NotificationAlertStack({
  variant = "default",
  spacing = "default",
  dense = false,
  className,
  children,
  ...props
}: Omit<React.ComponentProps<typeof Frame>, "stacked">) {
  return (
    <Frame
      stacked
      variant={variant}
      spacing={spacing}
      dense={dense}
      className={className}
      {...props}
    >
      {children}
    </Frame>
  )
}

export function NotificationAlertItem({
  className,
  onDismiss,
  ...props
}: NotificationAlertBaseProps) {
  const [dismissed, setDismissed] = React.useState(false)

  if (dismissed && !onDismiss) {
    return null
  }

  return (
    <FramePanel className="overflow-hidden p-0!">
      <NotificationAlertBody
        onDismiss={onDismiss}
        onInternalDismiss={() => {
          if (!onDismiss) setDismissed(true)
        }}
        className={cn(
          "rounded-none border-0 bg-transparent shadow-none",
          className
        )}
        {...props}
      />
    </FramePanel>
  )
}
