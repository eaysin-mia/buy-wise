import { z } from "zod"

export const ImportanceLevelSchema = z.enum(["LOW", "MEDIUM", "HIGH"])
export type ImportanceLevel = z.infer<typeof ImportanceLevelSchema>

export const ConditionSchema = z.enum([
  "NEW",
  "OPEN_BOX",
  "REFURBISHED",
  "USED",
  "UNKNOWN",
])
export type Condition = z.infer<typeof ConditionSchema>
