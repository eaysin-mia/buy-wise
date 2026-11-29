"use client"

import * as React from "react"
import { CheckCircle2Icon, CircleDashedIcon, Loader2Icon } from "lucide-react"

import {
  Trace,
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
  TraceDescription,
  TraceIcon,
  TraceLine,
  TraceTitle,
} from "@workspace/ui/components/trace"

export interface PlanStep {
  title: string
  status: "pending" | "running" | "completed" | "error"
  description?: string
}

export function PlanPart({
  title = "Agent Plan",
  steps,
  defaultOpen = true,
}: {
  title?: string
  steps: PlanStep[]
  defaultOpen?: boolean
}) {
  const completedCount = steps.filter((s) => s.status === "completed").length
  const isRunning = steps.some((s) => s.status === "running")

  return (
    <Trace>
      <TraceCollapsible defaultOpen={defaultOpen}>
        <TraceCollapsibleTrigger>
          <TraceLine status={isRunning ? "running" : undefined}>
            <TraceIcon>
              {isRunning ? (
                <Loader2Icon className="animate-spin" />
              ) : (
                <CheckCircle2Icon />
              )}
            </TraceIcon>
            <TraceTitle>{title}</TraceTitle>
            <TraceDescription>
              {completedCount} of {steps.length} steps complete
            </TraceDescription>
          </TraceLine>
        </TraceCollapsibleTrigger>
        <TraceCollapsibleContent>
          <Trace>
            {steps.map((step, idx) => (
              <TraceLine
                key={idx}
                status={
                  step.status === "running"
                    ? "running"
                    : step.status === "error"
                      ? "error"
                      : step.status === "pending"
                        ? "pending"
                        : undefined
                }
              >
                <TraceIcon>
                  {step.status === "running" ? (
                    <Loader2Icon className="animate-spin text-primary" />
                  ) : step.status === "completed" ? (
                    <CheckCircle2Icon className="text-success" />
                  ) : (
                    <CircleDashedIcon className="text-muted-foreground" />
                  )}
                </TraceIcon>
                <TraceTitle>{step.title}</TraceTitle>
                {step.description && (
                  <TraceDescription>{step.description}</TraceDescription>
                )}
              </TraceLine>
            ))}
          </Trace>
        </TraceCollapsibleContent>
      </TraceCollapsible>
    </Trace>
  )
}
