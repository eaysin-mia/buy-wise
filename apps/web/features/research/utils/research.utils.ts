export function createResearchIdempotencyKey(): string {
  return crypto.randomUUID()
}
