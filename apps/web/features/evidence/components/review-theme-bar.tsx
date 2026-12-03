"use client"

import { Progress } from "@workspace/ui/components/progress"

export interface ReviewThemeBarProps {
  readonly theme: string
  readonly positiveCount: number
  readonly mixedCount: number
  readonly negativeCount: number
}

export function ReviewThemeBar({
  theme,
  positiveCount,
  mixedCount,
  negativeCount,
}: ReviewThemeBarProps) {
  const total = positiveCount + mixedCount + negativeCount
  const positivePct = total > 0 ? Math.round((positiveCount / total) * 100) : 0

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2 text-sm">
        <span className="font-medium text-foreground">{theme}</span>
        <span className="text-xs text-muted-foreground tabular-nums">
          {positivePct}% positive · {total} reviews
        </span>
      </div>
      <Progress value={positivePct} aria-label={`${theme} sentiment`} />
    </div>
  )
}
