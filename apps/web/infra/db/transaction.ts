import "server-only"

import type { ClientSession } from "mongodb"

import { getMongoClient } from "@/infra/db/mongo-client"

/**
 * Execute a callback inside a MongoDB transaction session.
 */
export async function withTransaction<T>(
  fn: (session: ClientSession) => Promise<T>
): Promise<T> {
  const client = getMongoClient()
  const session = client.startSession()

  try {
    let result!: T
    await session.withTransaction(async () => {
      result = await fn(session)
    })
    return result
  } finally {
    await session.endSession()
  }
}
