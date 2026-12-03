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

// ── Sources & Sellers ───────────────────────────────────────────────────────

export const SourceTypeSchema = z.enum([
  "MANUFACTURER",
  "OFFICIAL_RETAILER",
  "RETAILER",
  "MARKETPLACE",
  "PRICE_AGGREGATOR",
  "PROFESSIONAL_REVIEW",
  "CUSTOMER_REVIEW",
  "COMMUNITY",
  "OTHER",
])
export type SourceType = z.infer<typeof SourceTypeSchema>

export const SourceMonetizationSchema = z.enum([
  "NONE",
  "AFFILIATE",
  "SPONSORED",
  "UNKNOWN",
])
export type SourceMonetization = z.infer<typeof SourceMonetizationSchema>

export const ImportChannelSchema = z.enum([
  "OFFICIAL_DISTRIBUTOR",
  "UNOFFICIAL_IMPORT",
  "UNKNOWN",
])
export type ImportChannel = z.infer<typeof ImportChannelSchema>

export const SourceStatusSchema = z.enum([
  "ACTIVE",
  "PAUSED",
  "DEGRADED",
  "DISABLED",
])
export type SourceStatus = z.infer<typeof SourceStatusSchema>

export const SourceCapabilitySchema = z.enum([
  "SEARCH",
  "PRODUCT",
  "LISTINGS",
  "REVIEWS",
  "AVAILABILITY",
  "METADATA",
])
export type SourceCapability = z.infer<typeof SourceCapabilitySchema>

export const IngestionMethodSchema = z.enum([
  "OFFICIAL_API",
  "STRUCTURED_FEED",
  "WEB_PAGE",
  "ALLOWED_CRAWLER",
  "MANUAL",
])
export type IngestionMethod = z.infer<typeof IngestionMethodSchema>

export const SellerTypeSchema = z.enum([
  "MANUFACTURER_STORE",
  "OFFICIAL_RETAILER",
  "AUTHORIZED_RETAILER",
  "RETAILER",
  "MARKETPLACE_SELLER",
  "REFURBISHER",
  "UNKNOWN",
])
export type SellerType = z.infer<typeof SellerTypeSchema>

// ── Listings & Prices ───────────────────────────────────────────────────────

export const AvailabilitySchema = z.enum([
  "IN_STOCK",
  "LOW_STOCK",
  "OUT_OF_STOCK",
  "PREORDER",
  "BACKORDER",
  "DISCONTINUED",
  "UNKNOWN",
])
export type Availability = z.infer<typeof AvailabilitySchema>

export const ListingStatusSchema = z.enum([
  "ACTIVE",
  "STALE",
  "REMOVED",
  "BLOCKED",
])
export type ListingStatus = z.infer<typeof ListingStatusSchema>

export const MatchResultSchema = z.enum([
  "SAME_PRODUCT",
  "DIFFERENT_VARIANT",
  "DIFFERENT_GENERATION",
  "BUNDLE",
  "REFURBISHED_OR_USED",
  "INSUFFICIENT_INFO",
])
export type MatchResult = z.infer<typeof MatchResultSchema>

export const MatchStateSchema = z.enum([
  "AUTO_ACCEPTED",
  "NEEDS_REVIEW",
  "CONFIRMED",
  "REJECTED",
  "UNMATCHED",
])
export type MatchState = z.infer<typeof MatchStateSchema>

export const MatchMethodSchema = z.enum([
  "IDENTIFIER_EXACT",
  "MODEL_NUMBER",
  "SOURCE_DECLARED",
  "TITLE_SIMILARITY",
  "SPEC_SIMILARITY",
  "LLM_ASSISTED",
  "MANUAL",
])
export type MatchMethod = z.infer<typeof MatchMethodSchema>

export const ListingFlagSchema = z.enum([
  "UNUSUALLY_LOW_PRICE",
  "UNUSUALLY_HIGH_PRICE",
  "SPEC_MISMATCH",
  "VARIANT_MISMATCH",
  "REGION_MISMATCH",
  "SELLER_IDENTITY_UNCLEAR",
  "USED_OR_REFURBISHED",
  "MISSING_WARRANTY",
  "ABNORMAL_LISTING_DATA",
  "PRICE_PARSE_ANOMALY",
  "INFLATED_LIST_PRICE",
])
export type ListingFlag = z.infer<typeof ListingFlagSchema>

export const FlagSeveritySchema = z.enum(["INFO", "WARNING"])
export type FlagSeverity = z.infer<typeof FlagSeveritySchema>

export const WarrantyProviderSchema = z.enum([
  "MANUFACTURER",
  "OFFICIAL_DISTRIBUTOR",
  "SELLER",
  "NONE",
  "UNKNOWN",
])
export type WarrantyProvider = z.infer<typeof WarrantyProviderSchema>

export const PriceStatusSchema = z.enum([
  "AT_HISTORICAL_LOW",
  "NEAR_LOW",
  "TYPICAL",
  "ABOVE_TYPICAL",
  "INSUFFICIENT_DATA",
])
export type PriceStatus = z.infer<typeof PriceStatusSchema>

// ── Evidence & Ingestion Runs ───────────────────────────────────────────────

export const EvidenceSubjectSchema = z.enum([
  "SPECIFICATION",
  "PRICE",
  "AVAILABILITY",
  "WARRANTY",
  "LIFECYCLE",
  "FEATURE",
  "REVIEW_THEME",
  "ISSUE",
  "TOTAL_COST",
  "IDENTITY",
  "RELATIONSHIP",
  "SELLER",
])
export type EvidenceSubject = z.infer<typeof EvidenceSubjectSchema>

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

export const EvidenceStatusSchema = z.enum([
  "ACTIVE",
  "SUPERSEDED",
  "DISPUTED",
  "RETRACTED",
])
export type EvidenceStatus = z.infer<typeof EvidenceStatusSchema>

export const ExtractionMethodSchema = z.enum([
  "STRUCTURED_FEED",
  "PARSER",
  "LLM",
  "MANUAL",
])
export type ExtractionMethod = z.infer<typeof ExtractionMethodSchema>

export const RunKindSchema = z.enum([
  "SEARCH",
  "PRODUCT_REFRESH",
  "LISTING_REFRESH",
  "REVIEW_INGEST",
  "COMMUNITY_INGEST",
])
export type RunKind = z.infer<typeof RunKindSchema>

export const RunTriggerSchema = z.enum([
  "SCHEDULED",
  "USER_RESEARCH",
  "TRACKED_PRODUCT",
  "MANUAL",
])
export type RunTrigger = z.infer<typeof RunTriggerSchema>

export const RunStatusSchema = z.enum([
  "QUEUED",
  "RUNNING",
  "SUCCEEDED",
  "PARTIAL",
  "FAILED",
  "CANCELLED",
])
export type RunStatus = z.infer<typeof RunStatusSchema>

export const IngestionErrorCodeSchema = z.enum([
  "FETCH_FAILED",
  "BLOCKED",
  "RATE_LIMITED",
  "TIMEOUT",
  "PARSE_FAILED",
  "VALIDATION_FAILED",
  "MATCH_FAILED",
  "AI_FAILED",
])
export type IngestionErrorCode = z.infer<typeof IngestionErrorCodeSchema>

export const JobTypeSchema = z.enum([
  "REFRESH_LISTING",
  "INGEST_REVIEWS",
  "RESEARCH_STAGE",
  "EVALUATE_ALERTS",
  "SEND_NOTIFICATION",
  "ROLLUP_PRICES",
  "RECOMPUTE_SUMMARY",
  "PURGE_USER",
  "CLEANUP",
  "REANALYZE",
])
export type JobType = z.infer<typeof JobTypeSchema>

export const JobStatusSchema = z.enum([
  "QUEUED",
  "RUNNING",
  "SUCCEEDED",
  "FAILED",
  "DEAD",
])
export type JobStatus = z.infer<typeof JobStatusSchema>

// ── Phase 2: Preferences, Watchlist, Alerts & Notifications ─────────────────

export const PremiumPreferenceSchema = z.enum([
  "AVOID",
  "NEUTRAL",
  "WILLING_IF_WORTH",
])
export type PremiumPreference = z.infer<typeof PremiumPreferenceSchema>

export const AlertTypeSchema = z.enum([
  "TARGET_PRICE",
  "PERCENT_DROP",
  "BACK_IN_STOCK",
])
export type AlertType = z.infer<typeof AlertTypeSchema>

export const PriceBasisSchema = z.enum(["ITEM_PRICE", "ESTIMATED_TOTAL"])
export type PriceBasis = z.infer<typeof PriceBasisSchema>

export const AlertModeSchema = z.enum(["ONCE", "REPEATING"])
export type AlertMode = z.infer<typeof AlertModeSchema>

export const NotificationChannelSchema = z.enum([
  "EMAIL",
  "IN_APP",
  "WEB_PUSH",
])
export type NotificationChannel = z.infer<typeof NotificationChannelSchema>

export const AlertStatusSchema = z.enum([
  "ACTIVE",
  "PAUSED",
  "TRIGGERED",
  "EXPIRED",
  "DELIVERY_FAILING",
])
export type AlertStatus = z.infer<typeof AlertStatusSchema>

export const AlertStatusReasonSchema = z.enum([
  "USER_PAUSED",
  "TRIGGERED_ONCE",
  "EXPIRED",
  "EMAIL_BOUNCED",
  "CAP_REACHED",
])
export type AlertStatusReason = z.infer<typeof AlertStatusReasonSchema>

export const NotificationTypeSchema = z.enum([
  "PRICE_DROP",
  "TARGET_REACHED",
  "BACK_IN_STOCK",
  "RESEARCH_COMPLETE",
  "SYSTEM",
])
export type NotificationType = z.infer<typeof NotificationTypeSchema>

export const DeliveryStatusSchema = z.enum([
  "PENDING",
  "SENT",
  "FAILED",
  "SKIPPED",
])
export type DeliveryStatus = z.infer<typeof DeliveryStatusSchema>
