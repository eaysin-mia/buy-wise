import { MongoClient } from "mongodb"
import { loadEnvUri } from "../lib/load-env-uri.mjs"

const client = new MongoClient(loadEnvUri())

try {
  await client.connect()
  const db = client.db()

  await db.collection("courses").createIndexes([
    {
      key: { slug: 1 },
      unique: true,
      partialFilterExpression: { deletedAt: null },
    },
  ])
  await db.collection("idempotency_keys").createIndexes([
    { key: { key: 1 }, unique: true },
    { key: { expiresAt: 1 }, expireAfterSeconds: 0 },
  ])

  console.log("Migration 001-create-indexes completed.")
} finally {
  await client.close()
}
