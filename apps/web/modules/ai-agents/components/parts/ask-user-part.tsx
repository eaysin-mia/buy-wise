import { type AskUserToolPart } from "@/modules/ai-agents/dtos/thread.dto"
import { StatusIcon } from "@/modules/ai-agents/components/status-icon"
import {
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
  TraceIcon,
  TraceLine,
  TraceTitle,
} from "@workspace/ui/components/trace"

export function AskUserPart({ part }: { part: AskUserToolPart }) {
  if (part.state !== "output-available") {
    return null
  }

  const count = part.output.length

  return (
    <TraceCollapsible>
      <TraceCollapsibleTrigger>
        <TraceLine>
          <TraceIcon>
            <StatusIcon />
          </TraceIcon>
          <TraceTitle>
            Asked {count} {count === 1 ? "question" : "questions"}
          </TraceTitle>
        </TraceLine>
      </TraceCollapsibleTrigger>
      <TraceCollapsibleContent>
        <dl className="flex flex-col gap-2">
          {part.output.map((entry) => (
            <div key={entry.question}>
              <dt>{entry.question}</dt>
              <dd className="text-foreground">{entry.answer}</dd>
            </div>
          ))}
        </dl>
      </TraceCollapsibleContent>
    </TraceCollapsible>
  )
}
