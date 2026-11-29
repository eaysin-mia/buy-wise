"use client"

import * as React from "react"
import { CpuIcon } from "lucide-react"

import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "@workspace/ui/components/hover-card"
import { Progress } from "@workspace/ui/components/progress"
import { Button } from "@workspace/ui/components/button"
import { cn } from "@workspace/ui/lib/utils"

interface ContextUsageProps {
  totalTokens?: number
  contextLimit?: number
  modelName?: string
}

export function ContextUsage({
  totalTokens = 0,
  contextLimit = 131072,
  modelName,
}: ContextUsageProps) {
  const safeLimit = Math.max(contextLimit, 1)
  const rawPercentage = Math.round((totalTokens / safeLimit) * 100)
  const displayPercentage = Math.min(100, Math.max(0, rawPercentage))

  const isExceeded = totalTokens > safeLimit
  const isHighUsage = rawPercentage >= 80

  const formatTokens = (val: number) => {
    if (val === 0) return "0"
    if (val >= 1000000) return `${(val / 1000000).toFixed(1)}M`
    if (val >= 1000) return `${(val / 1000).toFixed(1)}k`
    return `${val}`
  }

  return (
    <HoverCard>
      <HoverCardTrigger
        render={
          <Button
            variant="ghost"
            size="xs"
            className={cn(
              "text-xs transition-colors",
              isExceeded
                ? "font-medium text-destructive hover:text-destructive"
                : isHighUsage
                  ? "font-medium text-amber-500 hover:text-amber-600 dark:text-amber-400"
                  : "text-muted-foreground hover:text-foreground"
            )}
          >
            <CpuIcon data-icon="inline-start" className="size-3.5 shrink-0" />
            <span>
              {rawPercentage}%<span className="hidden sm:inline"> context</span>
            </span>
          </Button>
        }
      />
      <HoverCardContent align="end" className="w-72 space-y-3 p-3">
        <div className="flex items-center justify-between text-xs font-medium">
          <span>Context Window</span>
          <span
            className={cn(
              "font-mono",
              isExceeded
                ? "font-semibold text-destructive"
                : "text-muted-foreground"
            )}
          >
            {formatTokens(totalTokens)} / {formatTokens(safeLimit)}
          </span>
        </div>
        <Progress
          value={displayPercentage}
          className={cn(
            "h-1.5",
            isExceeded && "[&>div]:bg-destructive",
            !isExceeded && isHighUsage && "[&>div]:bg-amber-500"
          )}
        />
        <div className="flex items-center justify-between text-[11px] text-muted-foreground">
          {modelName ? (
            <span className="max-w-[160px] truncate">{modelName}</span>
          ) : (
            <span>Active Model</span>
          )}
          <span
            className={cn(
              isExceeded
                ? "font-semibold text-destructive"
                : isHighUsage
                  ? "font-medium text-amber-500"
                  : ""
            )}
          >
            {rawPercentage}% used
          </span>
        </div>
        <p className="text-[11px] text-muted-foreground">
          {isExceeded
            ? "Context limit exceeded. The model will truncate earlier turns or fail to reply."
            : isHighUsage
              ? "Context window is filling up. Consider starting a new thread soon."
              : "Plenty of context remaining for conversation and tool output."}
        </p>
      </HoverCardContent>
    </HoverCard>
  )
}
