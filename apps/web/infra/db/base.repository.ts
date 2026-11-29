import "server-only"

import type { Document, Filter } from "mongodb"

export interface SoftDeletableDocument extends Document {
  createdAt: Date
  updatedAt: Date
  deletedAt: Date | null
}

export function activeRecordFilter<T extends Document>(
  filter: Filter<T> = {}
): Filter<T> {
  return {
    ...filter,
    deletedAt: null,
  } as Filter<T>
}

export function buildAuditTimestamps() {
  const now = new Date()
  return {
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  }
}
