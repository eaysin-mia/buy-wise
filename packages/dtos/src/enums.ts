import { z } from "zod"

export const CountryCodeSchema = z.string().trim().length(2).toUpperCase()
export type CountryCode = z.infer<typeof CountryCodeSchema>

export const CurrencyCodeSchema = z.string().trim().length(3).toUpperCase()
export type CurrencyCode = z.infer<typeof CurrencyCodeSchema>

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

export const SearchProviderSchema = z.enum(["TAVILY"])
export type SearchProvider = z.infer<typeof SearchProviderSchema>

export const RecordStatusSchema = z.enum([
  "DRAFT",
  "ACTIVE",
  "MERGED",
  "ARCHIVED",
])
export type RecordStatus = z.infer<typeof RecordStatusSchema>

export const LifecycleStageSchema = z.enum([
  "UPCOMING",
  "CURRENT",
  "SUPERSEDED",
  "DISCONTINUED",
  "UNKNOWN",
])
export type LifecycleStage = z.infer<typeof LifecycleStageSchema>

export const DatePrecisionSchema = z.enum(["YEAR", "MONTH", "DAY"])
export type DatePrecision = z.infer<typeof DatePrecisionSchema>

export const RefreshStateSchema = z.enum([
  "IDLE",
  "QUEUED",
  "RUNNING",
  "FAILED",
])
export type RefreshState = z.infer<typeof RefreshStateSchema>

export const ImageRightsSchema = z.enum([
  "PERMITTED",
  "LINK_ONLY",
  "RESTRICTED",
])
export type ImageRights = z.infer<typeof ImageRightsSchema>

export const IdentifierTypeSchema = z.enum([
  "GTIN",
  "MPN",
  "MODEL_NUMBER",
  "SKU",
  "MARKETPLACE_ID",
])
export type IdentifierType = z.infer<typeof IdentifierTypeSchema>

export const IdentifierFormatSchema = z.enum(["UPC", "EAN", "GTIN", "ASIN"])
export type IdentifierFormat = z.infer<typeof IdentifierFormatSchema>

export const SpecValueTypeSchema = z.enum([
  "NUMBER",
  "TEXT",
  "BOOLEAN",
  "ENUM",
  "RANGE",
  "LIST_TEXT",
])
export type SpecValueType = z.infer<typeof SpecValueTypeSchema>

export const SpecDirectionSchema = z.enum([
  "HIGHER_BETTER",
  "LOWER_BETTER",
  "NEUTRAL",
  "MATCH_REQUIRED",
])
export type SpecDirection = z.infer<typeof SpecDirectionSchema>

export const SpecResolutionStatusSchema = z.enum([
  "VERIFIED",
  "SINGLE_SOURCE",
  "CONFLICTING",
  "UNVERIFIED",
])
export type SpecResolutionStatus = z.infer<typeof SpecResolutionStatusSchema>

export const UnitDimensionSchema = z.enum([
  "LENGTH",
  "AREA",
  "VOLUME",
  "MASS",
  "TIME",
  "POWER",
  "ENERGY",
  "CHARGE",
  "VOLTAGE",
  "CURRENT",
  "FREQUENCY",
  "DATA_SIZE",
  "DATA_RATE",
  "TEMPERATURE",
  "PRESSURE",
  "LUMINANCE",
  "SOUND_LEVEL",
  "RESOLUTION",
  "PERCENT",
  "COUNT",
  "NONE",
])
export type UnitDimension = z.infer<typeof UnitDimensionSchema>

export const ProductOriginSchema = z.enum([
  "PIPELINE",
  "ADMIN",
  "USER_REQUEST",
])
export type ProductOrigin = z.infer<typeof ProductOriginSchema>

export const AdminActionSchema = z.enum([
  "PRODUCT_MERGE",
  "VARIANT_MERGE",
  "LISTING_REMATCH",
  "LISTING_BLOCK",
  "LISTING_UNBLOCK",
  "EVIDENCE_RETRACT",
  "THEME_APPROVE",
  "ISSUE_DISMISS",
  "SOURCE_CREATE",
  "SOURCE_UPDATE",
  "SOURCE_DISABLE",
  "CATALOG_EDIT",
  "USER_BAN",
  "USER_UNBAN",
  "USER_ROLE_CHANGE",
])
export type AdminAction = z.infer<typeof AdminActionSchema>

export const AuditTargetTypeSchema = z.enum([
  "PRODUCT",
  "VARIANT",
  "BRAND",
  "CATEGORY",
  "LISTING",
  "SELLER",
  "SOURCE",
  "EVIDENCE",
  "THEME",
  "ISSUE_CLUSTER",
  "USER",
])
export type AuditTargetType = z.infer<typeof AuditTargetTypeSchema>

export const UserRoleSchema = z.enum(["user", "editor", "admin"])
export type UserRole = z.infer<typeof UserRoleSchema>
