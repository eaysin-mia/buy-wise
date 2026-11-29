"use client"

import * as React from "react"
import { CheckIcon, ChevronDownIcon, SparklesIcon } from "lucide-react"

import { type GatewayModel } from "@/modules/ai-agents/providers/models"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu"

export const EFFORTS = [
  { value: "low", label: "Low Effort" },
  { value: "medium", label: "Medium Effort (Default)" },
  { value: "high", label: "High Effort" },
]

export function ModelSelect({
  models,
  value,
  onValueChange,
  effort = "medium",
  onEffortChange,
}: {
  models: GatewayModel[]
  value: string
  onValueChange: (value: string) => void
  effort?: string
  onEffortChange?: (effort: string) => void
}) {
  const currentModel = models.find((m) => m.id === value)
  const displayName =
    currentModel?.name ?? value.split("/").pop() ?? "Select model"

  const currentEffortLabel =
    EFFORTS.find((e) => e.value === (effort || "medium"))?.label.split(
      " "
    )[0] ?? "Medium"

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <button
            type="button"
            aria-label="Select AI Model"
            className="flex items-center gap-1.5 rounded-lg border border-border/80 bg-background px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <span className="xs:max-w-[170px] max-w-[130px] truncate sm:max-w-[220px]">
              {displayName}
            </span>
            <ChevronDownIcon className="size-3.5 shrink-0 text-muted-foreground" />
          </button>
        }
      />
      <DropdownMenuContent align="end" side="top" className="w-64">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Models</DropdownMenuLabel>
          {models.map((model) => {
            const isSelected = model.id === value
            return (
              <DropdownMenuItem
                key={model.id}
                onClick={() => onValueChange(model.id)}
                className="flex items-center justify-between text-xs"
              >
                <span className="truncate">{model.name}</span>
                {isSelected && (
                  <CheckIcon className="size-3.5 shrink-0 text-primary" />
                )}
              </DropdownMenuItem>
            )
          })}
        </DropdownMenuGroup>

        {onEffortChange && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuSub>
                <DropdownMenuSubTrigger className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-1.5">
                    <SparklesIcon className="size-3.5 text-muted-foreground" />
                    <span>Thinking Effort</span>
                  </div>
                  <span className="text-[11px] text-muted-foreground">
                    {currentEffortLabel}
                  </span>
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent className="w-52">
                  <DropdownMenuLabel>Thinking Effort</DropdownMenuLabel>
                  {EFFORTS.map((item) => {
                    const isSelected = (effort || "medium") === item.value
                    return (
                      <DropdownMenuItem
                        key={item.value}
                        onClick={() => onEffortChange(item.value)}
                        className="flex items-center justify-between text-xs"
                      >
                        <span>{item.label}</span>
                        {isSelected && (
                          <CheckIcon className="size-3.5 shrink-0 text-primary" />
                        )}
                      </DropdownMenuItem>
                    )
                  })}
                </DropdownMenuSubContent>
              </DropdownMenuSub>
            </DropdownMenuGroup>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
