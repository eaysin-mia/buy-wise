"use client"

import * as React from "react"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@workspace/ui/components/alert-dialog"
import { Spinner } from "@workspace/ui/components/spinner"
import { AlertTriangleIcon } from "lucide-react"

export interface ConfirmDialogProps {
  /** Controlled open state */
  open?: boolean
  /** Controlled onOpenChange callback */
  onOpenChange?: (open: boolean) => void
  /** Optional custom trigger button or element */
  trigger?: React.ReactNode
  /** Dialog title */
  title: React.ReactNode
  /** Dialog description explaining the consequences of the action */
  description?: React.ReactNode
  /** Confirm button label (defaults to "Confirm") */
  confirmText?: string
  /** Cancel button label (defaults to "Cancel") */
  cancelText?: string
  /** Button visual treatment ("destructive" | "default") */
  variant?: "destructive" | "default"
  /** Whether the confirm action is actively executing/pending */
  isLoading?: boolean
  /** Optional media icon to display in the header */
  media?: React.ReactNode
  /** Callback fired when user clicks confirm */
  onConfirm?: () => void | Promise<void>
  /** Callback fired when user cancels */
  onCancel?: () => void
}

export function ConfirmDialog({
  open,
  onOpenChange,
  trigger,
  title,
  description,
  confirmText = "Confirm",
  cancelText = "Cancel",
  variant = "destructive",
  isLoading = false,
  media,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const handleConfirm = async (e: React.MouseEvent) => {
    e.preventDefault()
    if (isLoading) return
    await onConfirm?.()
    onOpenChange?.(false)
  }

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      {trigger && <AlertDialogTrigger render={trigger as React.ReactElement} />}
      <AlertDialogContent>
        <AlertDialogHeader>
          {media ||
            (variant === "destructive" ? (
              <AlertDialogMedia className="text-destructive">
                <AlertTriangleIcon />
              </AlertDialogMedia>
            ) : null)}
          <AlertDialogTitle>{title}</AlertDialogTitle>
          {description && (
            <AlertDialogDescription>{description}</AlertDialogDescription>
          )}
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={onCancel} disabled={isLoading}>
            {cancelText}
          </AlertDialogCancel>
          <AlertDialogAction
            variant={variant}
            onClick={handleConfirm}
            disabled={isLoading}
          >
            {isLoading && <Spinner data-icon="inline-start" />}
            {confirmText}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
