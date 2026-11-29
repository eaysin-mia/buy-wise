"use client"

import * as React from "react"
import { Button } from "@workspace/ui/components/button"
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@workspace/ui/components/tooltip"
import { CheckIcon, CopyIcon } from "lucide-react"
import { cn } from "@workspace/ui/lib/utils"

export interface CopyButtonProps extends Omit<
  React.ComponentProps<typeof Button>,
  "onClick"
> {
  /** The text value to copy to clipboard */
  value: string
  /** Duration in milliseconds to show the copied state (defaults to 2000) */
  timeout?: number
  /** Callback fired after successfully copying */
  onCopy?: () => void
  /** Label shown in tooltip before copying */
  label?: string
  /** Label shown in tooltip after copying */
  copiedLabel?: string
  /** Whether to disable tooltip */
  showTooltip?: boolean
}

export function CopyButton({
  value,
  timeout = 2000,
  onCopy,
  label = "Copy",
  copiedLabel = "Copied!",
  showTooltip = true,
  variant = "ghost",
  size = "icon-xs",
  className,
  ...props
}: CopyButtonProps) {
  const [hasCopied, setHasCopied] = React.useState(false)

  const handleCopy = React.useCallback(async () => {
    try {
      await navigator.clipboard.writeText(value)
      setHasCopied(true)
      onCopy?.()
    } catch {
      // Fallback for non-secure contexts
      const textarea = document.createElement("textarea")
      textarea.value = value
      textarea.style.position = "fixed"
      textarea.style.opacity = "0"
      document.body.appendChild(textarea)
      textarea.select()
      document.execCommand("copy")
      document.body.removeChild(textarea)
      setHasCopied(true)
      onCopy?.()
    }
  }, [value, onCopy])

  React.useEffect(() => {
    if (!hasCopied) return
    const timer = setTimeout(() => setHasCopied(false), timeout)
    return () => clearTimeout(timer)
  }, [hasCopied, timeout])

  const button = (
    <Button
      data-slot="copy-button"
      variant={variant}
      size={size}
      onClick={handleCopy}
      aria-label={hasCopied ? copiedLabel : label}
      className={className}
      {...props}
    >
      {hasCopied ? (
        <CheckIcon data-icon="inline-start" className="text-success" />
      ) : (
        <CopyIcon data-icon="inline-start" />
      )}
    </Button>
  )

  if (!showTooltip) {
    return button
  }

  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger render={button} />
        <TooltipContent side="top">
          {hasCopied ? copiedLabel : label}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )
}
