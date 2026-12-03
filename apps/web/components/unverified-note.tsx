import { HelpCircleIcon } from "lucide-react"

import { MESSAGES } from "@/constants/messages"
import { cn } from "@/utils"

export interface UnverifiedNoteProps {
  readonly label?: string
  readonly className?: string
}

export function UnverifiedNote({
  label = MESSAGES.common.unverified,
  className,
}: UnverifiedNoteProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 text-sm text-muted-foreground",
        className
      )}
    >
      <HelpCircleIcon className="size-3.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  )
}
