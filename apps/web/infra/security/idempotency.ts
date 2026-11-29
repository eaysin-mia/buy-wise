import "server-only"

import { MongoServerError } from "mongodb"

import { getDb } from "@/infra/db/mongo-client"

/**
 * Atomically claim an idempotency key in MongoDB for webhooks or retried mutations.
 * Returns `true` if claimed for the first time, `false` if already active/processed.
 */
export async function claimIdempotencyKey(
  key: string,
  ttlSeconds = 60 * 60 * 24
): Promise<boolean> {
  const collection = getDb().collection("idempotency_keys")
  const now = new Date()
  const expiresAt = new Date(now.getTime() + ttlSeconds * 1000)

  await collection.deleteOne({ key, expiresAt: { $lte: now } })

  try {
    await collection.insertOne({ key, createdAt: now, expiresAt })
    return true
  } catch (error) {
    if (error instanceof MongoServerError && error.code === 11000) {
      return false
    }
    throw error
  }
}
