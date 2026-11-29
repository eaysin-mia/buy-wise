import { ValidationError } from "@/infra/errors/app-error"
import { mapErrorToResponse } from "@/infra/errors/http-error.mapper"
import { requireUser } from "@/infra/auth/session"
import { runChatStreamWorkflow } from "@/modules/ai-agents/workflows/chat-stream.workflow"

export const maxDuration = 30

export async function POST(req: Request) {
  try {
    await requireUser()

    let body: unknown
    try {
      body = await req.json()
    } catch {
      throw new ValidationError("Invalid JSON body.")
    }

    return await runChatStreamWorkflow(body, req.signal)
  } catch (error) {
    return mapErrorToResponse(error)
  }
}
