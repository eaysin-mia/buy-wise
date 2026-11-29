import * as React from "react"
import { PlusIcon } from "lucide-react"

import { Button } from "@workspace/ui/components/button"

export function NewChatButton({ onClick }: { onClick?: () => void }) {
  if (onClick) {
    return (
      <Button
        variant="secondary"
        onClick={onClick}
        aria-label="New chat"
        className="size-8 p-0 text-xs font-medium sm:h-8 sm:w-auto sm:gap-1.5 sm:px-3 sm:text-sm"
      >
        <PlusIcon className="size-4 shrink-0" />
        <span className="hidden sm:inline">New Chat</span>
      </Button>
    )
  }

  return (
    <Button
      variant="secondary"
      render={<a href="/chat" />}
      nativeButton={false}
      aria-label="New chat"
      className="size-8 p-0 text-xs font-medium sm:h-8 sm:w-auto sm:gap-1.5 sm:px-3 sm:text-sm"
    >
      <PlusIcon className="size-4 shrink-0" />
      <span className="hidden sm:inline">New Chat</span>
    </Button>
  )
}
