import "server-only"

import { logger } from "@/infra/logger/logger"

type EventHandler<TPayload = unknown> = (
  payload: TPayload
) => Promise<void> | void

class TypedEventBus {
  private handlers = new Map<string, Set<EventHandler>>()

  on<TPayload>(event: string, handler: EventHandler<TPayload>) {
    const existing = this.handlers.get(event) ?? new Set<EventHandler>()
    const wrapped: EventHandler = (payload) => handler(payload as TPayload)
    existing.add(wrapped)
    this.handlers.set(event, existing)

    return () => {
      this.handlers.get(event)?.delete(wrapped)
    }
  }

  async emit<TPayload>(event: string, payload: TPayload) {
    const subscribers = this.handlers.get(event)
    if (!subscribers?.size) return

    for (const handler of subscribers) {
      try {
        await handler(payload)
      } catch (error) {
        logger.error("Domain event handler failed", {
          event,
          error: error instanceof Error ? error.message : String(error),
        })
      }
    }
  }
}

export const eventBus = new TypedEventBus()
