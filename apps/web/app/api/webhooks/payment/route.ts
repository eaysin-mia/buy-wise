import { createHmac, timingSafeEqual } from "node:crypto"
import { z } from "zod"

import { env } from "@/infra/env"
import { UnauthorizedError } from "@/infra/errors/app-error"
import { mapErrorToResponse } from "@/infra/errors/http-error.mapper"
import { logger } from "@/infra/logger/logger"
import { claimIdempotencyKey } from "@/infra/security/idempotency"

const paymentWebhookSchema = z.object({
  id: z.string().min(1),
  type: z.string().min(1),
})

function verifySignature(rawBody: string, signatureHeader: string | null) {
  if (!env.PAYMENT_WEBHOOK_SECRET || !signatureHeader) {
    throw new UnauthorizedError("Missing webhook signature or secret")
  }

  const expected = createHmac("sha256", env.PAYMENT_WEBHOOK_SECRET)
    .update(rawBody)
    .digest("hex")

  const actualBuf = Buffer.from(signatureHeader)
  const expectedBuf = Buffer.from(expected)

  if (
    actualBuf.length !== expectedBuf.length ||
    !timingSafeEqual(actualBuf, expectedBuf)
  ) {
    throw new UnauthorizedError("Invalid webhook signature")
  }
}

export async function POST(req: Request) {
  try {
    const rawBody = await req.text()
    const signature = req.headers.get("x-webhook-signature")
    verifySignature(rawBody, signature)

    const payload = paymentWebhookSchema.parse(JSON.parse(rawBody))

    const claimed = await claimIdempotencyKey(`webhook:payment:${payload.id}`)
    if (!claimed) {
      return Response.json({ ok: true, deduplicated: true })
    }

    logger.info("Processed payment webhook", {
      eventId: payload.id,
      type: payload.type,
    })

    return Response.json({ ok: true })
  } catch (error) {
    return mapErrorToResponse(error)
  }
}
