import { z } from "zod"

export const ResearchModeSchema = z.enum([
  "PRODUCT",
  "COMPARE",
  "REQUIREMENTS",
  "ALTERNATIVES",
  "DEEP",
])
export type ResearchMode = z.infer<typeof ResearchModeSchema>

export const QueryInputTypeSchema = z.enum([
  "PRODUCT_NAME",
  "MODEL_NUMBER",
  "URL",
  "NATURAL_LANGUAGE",
  "CATEGORY",
])
export type QueryInputType = z.infer<typeof QueryInputTypeSchema>

export const MessageRoleSchema = z.enum(["USER", "ASSISTANT"])
export type MessageRole = z.infer<typeof MessageRoleSchema>

export const ResearchStatusSchema = z.enum([
  "NEEDS_CLARIFICATION",
  "QUEUED",
  "RUNNING",
  "PARTIAL",
  "COMPLETED",
  "FAILED",
  "CANCELLED",
])
export type ResearchStatus = z.infer<typeof ResearchStatusSchema>

export const ResearchStageSchema = z.enum([
  "IDENTIFY_PRODUCT",
  "FIND_SELLERS",
  "COLLECT_PRICES",
  "COLLECT_SPECS",
  "COLLECT_REVIEWS",
  "COLLECT_COMMUNITY",
  "FIND_ALTERNATIVES",
  "ANALYZE",
  "BUILD_REPORT",
])
export type ResearchStage = z.infer<typeof ResearchStageSchema>

export const StageStatusSchema = z.enum([
  "PENDING",
  "RUNNING",
  "DONE",
  "SKIPPED",
  "FAILED",
])
export type StageStatus = z.infer<typeof StageStatusSchema>

export const RequirementTypeSchema = z.enum([
  "HARD_CONSTRAINT",
  "SOFT_PREFERENCE",
  "EXCLUSION",
])
export type RequirementType = z.infer<typeof RequirementTypeSchema>

export const ReportVerdictSchema = z.enum([
  "BUY_NOW",
  "WAIT",
  "CONSIDER_ALTERNATIVES",
  "INSUFFICIENT_DATA",
])
export type ReportVerdict = z.infer<typeof ReportVerdictSchema>

export const ReportSectionKeySchema = z.enum([
  "EXECUTIVE_SUMMARY",
  "PRODUCT_OVERVIEW",
  "CURRENT_PRICES",
  "PRICE_HISTORY",
  "SELLERS",
  "SPECIFICATIONS",
  "CUSTOMER_FEEDBACK",
  "PROFESSIONAL_REVIEWS",
  "COMMUNITY_FEEDBACK",
  "RECURRING_ISSUES",
  "ALTERNATIVES",
  "WARRANTY",
  "TOTAL_COST",
  "USER_ANALYSIS",
])
export type ReportSectionKey = z.infer<typeof ReportSectionKeySchema>
