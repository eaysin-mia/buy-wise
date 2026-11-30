import { z } from "zod"

export const ClaimKindSchema = z.enum([
  "SOURCE_CLAIM",
  "INDEPENDENT_MEASUREMENT",
  "USER_OPINION",
  "COMMUNITY_OPINION",
  "SYSTEM_OBSERVATION",
  "AI_DERIVED",
])
export type ClaimKind = z.infer<typeof ClaimKindSchema>

export const ClaimSupportSchema = z.enum(["SUPPORTED", "PARTIAL", "UNVERIFIED"])
export type ClaimSupport = z.infer<typeof ClaimSupportSchema>
