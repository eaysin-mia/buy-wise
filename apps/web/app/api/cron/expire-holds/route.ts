import { UnauthorizedError } from "@/infra/errors/app-error"
import { mapErrorToResponse } from "@/infra/errors/http-error.mapper"
import { env } from "@/infra/env"
import { logger } from "@/infra/logger/logger"

export async function GET(req: Request) {
  try {
    const authHeader = req.headers.get("authorization")
    if (!env.CRON_SECRET || authHeader !== `Bearer ${env.CRON_SECRET}`) {
      throw new UnauthorizedError("Invalid cron secret")
    }

    logger.info("Cron job executed: expire-holds")
    return Response.json({ ok: true, timestamp: new Date().toISOString() })
  } catch (error) {
    return mapErrorToResponse(error)
  }
}
