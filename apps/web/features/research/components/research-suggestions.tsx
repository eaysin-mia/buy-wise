"use client"

import { Button } from "@workspace/ui/components/button"

const DEFAULT_SUGGESTIONS: readonly string[] = [
  "Best wireless ANC headphones under 15,000 BDT",
  "Compare Logitech MX Master 3S vs Keychron M6",
  "Is Nothing Phone (2a) worth buying right now?",
  "Best 27-inch 1440p monitor for coding and design",
]

export interface ResearchSuggestionsProps {
  readonly suggestions?: readonly string[]
  readonly disabled?: boolean
  readonly onSelect: (prompt: string) => void
}

export function ResearchSuggestions({
  suggestions = DEFAULT_SUGGESTIONS,
  disabled = false,
  onSelect,
}: ResearchSuggestionsProps) {
  return (
    <div className="flex flex-wrap justify-center gap-2">
      {suggestions.map((prompt) => (
        <Button
          key={prompt}
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled}
          className="h-auto rounded-full px-3.5 py-1.5 text-xs font-normal text-muted-foreground hover:text-foreground"
          onClick={() => onSelect(prompt)}
        >
          {prompt}
        </Button>
      ))}
    </div>
  )
}
