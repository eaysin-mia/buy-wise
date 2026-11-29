import { Chat } from "@/modules/ai-agents/components/chat"
import { MODELS } from "@/modules/ai-agents/providers/models"
import type { Metadata } from "next"

export const metadata: Metadata = {
  title: "Chat",
  description:
    "A chatbot template built using shadcn/ui, shadcn/react and shadcn/typeset, powered by OpenRouter and Vercel AI Gateway.",
}

export default function Page() {
  return (
    <div className="relative flex h-full max-h-full min-h-0 flex-1 flex-col overflow-hidden">
      <Chat models={MODELS} />
    </div>
  )
}
