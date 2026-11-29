"use client"

import * as React from "react"
import { BotIcon, ChevronRightIcon } from "lucide-react"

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

export function SubagentPart({
  name,
  role,
  status = "done",
  duration,
  children,
}: {
  name: string
  role?: string
  status?: "running" | "error" | "done"
  duration?: number
  children?: React.ReactNode
}) {
  return (
    <Trace>
      <TraceCollapsible>
        <TraceCollapsibleTrigger>
          <TraceLine status={status === "running" ? "running" : undefined}>
            <TraceIcon>
              <BotIcon />
            </TraceIcon>
            <TraceTitle>Subagent: {name}</TraceTitle>
            {role && <TraceDescription>{role}</TraceDescription>}
            {duration && (
              <TraceDescription>
                {Math.round(duration / 1000)}s
              </TraceDescription>
            )}
            <TraceIcon>
              <ChevronRightIcon />
            </TraceIcon>
          </TraceLine>
        </TraceCollapsibleTrigger>
        <TraceCollapsibleContent>
          <div className="pl-4">
            {children || (
              <Trace>
                <TraceLine>
                  <TraceTitle>Subagent task completed</TraceTitle>
                </TraceLine>
              </Trace>
            )}
          </div>
        </TraceCollapsibleContent>
      </TraceCollapsible>
    </Trace>
  )
}
