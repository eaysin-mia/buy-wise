import "server-only"

import { MongoClient, type Db } from "mongodb"

import { env } from "@/infra/env"

declare global {
  var __mongoClient: MongoClient | undefined
}

/**
 * HMR-safe singleton MongoClient shared across Better Auth, health checks, and repositories.
 */
export function getMongoClient(): MongoClient {
  if (!globalThis.__mongoClient) {
    globalThis.__mongoClient = new MongoClient(env.MONGODB_URI)
  }

  return globalThis.__mongoClient
}

export function getDb(): Db {
  return getMongoClient().db()
}
