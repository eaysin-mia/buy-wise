# shared-dto-contracts Specification

## Purpose

Defines runtime-validatable Zod schemas, inferred TypeScript DTO types, and bounded enum contracts in `@buywise/dtos` shared across backend and frontend packages.

## Requirements

### Requirement: Error codes support both runtime Zod validation and constant lookup
The shared DTO package SHALL export both a Zod enum schema (`ErrorCodeSchema`) and a constant lookup object (`ErrorCode`) for all platform error codes so HTTP filters and API clients can validate error codes at runtime.

#### Scenario: Valid error code passes schema validation
- **WHEN** a response payload contains `code: "AI_QUOTA_EXCEEDED"`
- **THEN** `ErrorCodeSchema.safeParse` succeeds and narrows the value to `ErrorCode`

#### Scenario: Unknown error code is rejected by schema validation
- **WHEN** a response payload contains an unrecognized string such as `"UNKNOWN_XYZ"`
- **THEN** `ErrorCodeSchema.safeParse` fails validation

### Requirement: Evidence ID arrays in AI DTOs enforce upper bounds
All AI DTO schemas that accept or return `evidenceIds` arrays SHALL enforce a maximum length of 20 items, consistent with research synthesizer and message schemas.

#### Scenario: Review analyzer and alternative engine cap evidence IDs at 20
- **WHEN** a review analysis or alternative engine output contains more than 20 `evidenceIds` on a single item
- **THEN** schema validation rejects the oversized array

### Requirement: Sub-schemas export inferred TypeScript types
Every named object schema in `@buywise/dtos` that is referenced as a field or parameter across workspace boundaries SHALL export an inferred `z.infer` TypeScript type.

#### Scenario: Query parser and synthesizer sub-types are importable
- **WHEN** an API domain service or web component imports `ParsedRequirementDto`, `ParsedPriorityDto`, `FitItemBadgeDto`, `ProductFitDto`, or `ReportSectionDraftDto` from `@buywise/dtos/ai`
- **THEN** TypeScript resolves the inferred types without requiring local type re-declarations

### Requirement: Country and currency codes use shared normalized ISO schemas
All DTOs accepting country or currency codes SHALL reuse shared `CountryCodeSchema` (2-letter uppercase ISO) and `CurrencyCodeSchema` (3-letter uppercase ISO) from `@buywise/dtos`, normalizing lowercase inputs to uppercase.

#### Scenario: Lowercase ISO codes are normalized
- **WHEN** a DTO payload provides `country: "bd"` or `currency: "bdt"`
- **THEN** schema parsing trims and normalizes them to `"BD"` and `"BDT"`

#### Scenario: Invalid ISO code length fails validation
- **WHEN** a DTO payload provides `country: "BGD"` or `currency: "TAKA"`
- **THEN** schema parsing rejects the input

### Requirement: Root DTO package exports slug, ObjectId, cursor pagination, and catalog/admin enums
The `@buywise/dtos` root package SHALL export `SlugSchema`, `ObjectIdStringSchema`, `CursorPaginationQuerySchema`, and the `DATA_MODEL.md` §3 catalog and admin enums, while `@buywise/dtos/catalog` and `@buywise/dtos/admin` export module-specific DTOs.

#### Scenario: SlugSchema accepts valid kebab-case values and rejects invalid ones
- **WHEN** `SlugSchema.safeParse("samsung-galaxy-s25-ultra")` is called
- **THEN** validation succeeds; `"Samsung Galaxy"` or `"SAMSUNG"` fails validation

#### Scenario: ObjectIdStringSchema validates 24-hex ObjectId strings
- **WHEN** `ObjectIdStringSchema.safeParse("65f1a2b3c4d5e6f7a8b9c0d1")` is called
- **THEN** validation succeeds; `"not-an-id"` fails validation

#### Scenario: Subpath exports @buywise/dtos/catalog and @buywise/dtos/admin resolve cleanly
- **WHEN** an API module or web feature imports from `@buywise/dtos/catalog` or `@buywise/dtos/admin`
- **THEN** TypeScript and runtime ESM resolution succeed with full Zod schemas and `z.infer` types

### Requirement: Cursor-based pagination replaces offset pagination in root DTOs
The `@buywise/dtos` root package SHALL export `CursorPaginationQuerySchema` (`limit`, `cursor`) and `createCursorPaginatedSchema()` matching `API_SPEC.md` §1, without keeping legacy offset-based `PaginationQuerySchema`.

#### Scenario: CursorPaginationQuerySchema validates limit and optional opaque cursor
- **WHEN** `CursorPaginationQuerySchema.safeParse({ limit: "20", cursor: "abc123" })` is called
- **THEN** validation succeeds with `limit: 20` and `cursor: "abc123"`

### Requirement: Phase 2 enums and DTO subpath exports
`@buywise/dtos` SHALL export all Phase 2 enums (`SourceType`, `SourceStatus`, `SourceCapability`, `IngestionMethod`, `SellerType`, `Availability`, `ListingStatus`, `MatchResult`, `MatchState`, `MatchMethod`, `ListingFlag`, `FlagSeverity`, `WarrantyProvider`, `PriceStatus`, `EvidenceSubject`, `ClaimKind`, `EvidenceStatus`, `ExtractionMethod`, `RunKind`, `RunTrigger`, `RunStatus`, `IngestionErrorCode`) and expose Zod DTO schemas under `@buywise/dtos/sources`, `@buywise/dtos/listings`, `@buywise/dtos/prices`, and `@buywise/dtos/evidence`.

#### Scenario: Subpath imports resolve cleanly
- **WHEN** `apps/api` or `apps/web` imports schemas and inferred types from `@buywise/dtos/sources`, `@buywise/dtos/listings`, `@buywise/dtos/prices`, or `@buywise/dtos/evidence`
- **THEN** TypeScript resolves all types and Zod schemas with strict validation

### Requirement: Job queue and ingestion pipeline enums and DTO contracts
`@buywise/dtos` SHALL export `JobTypeSchema`, `JobStatusSchema`, and minor-unit conversion helpers, while `@buywise/dtos/sources` exports public source, manual run, `Job`, `PageSnapshot`, and `ParsedPageOffer` schemas, `@buywise/dtos/catalog` exports `ResolveProductSchema` and refresh DTOs, and `@buywise/dtos/matching` exports entity matching contracts.

#### Scenario: Ingestion, catalog, and matching DTO subpath imports validate cleanly
- **WHEN** `apps/api` or `apps/web` parses payloads using `@buywise/dtos/sources` (`PublicSourceSchema`, `TriggerSourceRunSchema`, `JobSchema`), `@buywise/dtos/catalog` (`ResolveProductSchema`, `ProductRefreshResponseSchema`), or `@buywise/dtos/matching` (`EntityMatchDecisionSchema`)
- **THEN** TypeScript types and runtime Zod validation succeed across subpath exports without circular dependencies or duplicate `@buywise/dtos/ingestion` exports

### Requirement: Research session, report, message, and sharing DTO contracts
`@buywise/dtos/research` SHALL export complete Zod schemas and `z.infer` types for research requests, sessions, clarification and share params, paginated histories, reports, messages, and sharing, and `@buywise/dtos/ai` SHALL export `ResearchSynthesizerInputSchema` and `ResearchSynthesizerInputDto` for verified synthesis context.

#### Scenario: Research DTO schemas validate API requests and responses
- **WHEN** `apps/api` or `apps/web` validates `/v1/research/*` payloads using `@buywise/dtos/research` or `@buywise/dtos/ai`
- **THEN** `CreateResearchSchema`, `ResearchSessionSchema` (with `brandNames`/`productNames`), `ClarificationAnswersSchema`, `ShareTokenParamSchema`, `ResearchStageCountsSchema`, `ResearchReportSchema` (with `USER_ANALYSIS`), `ResearchMessageSchema`, `PaginatedResearchSessionsSchema`, `ShareResearchResponseSchema`, and `ResearchSynthesizerInputSchema` validate shapes strictly and share inferred TypeScript types

### Requirement: Job payload and internal operational result DTO contracts
`@buywise/dtos/sources` `JobPayloadSchema` SHALL accept an optional `researchSessionId` (`ObjectIdStringSchema`) alongside existing ingestion target fields, and `@buywise/dtos/sources` SHALL export `InternalTickResultSchema` (`InternalTickResultDto`) and `DailyPriceRollupResultSchema` (`DailyPriceRollupResultDto`) so controllers and services never export ad-hoc HTTP result interfaces.

#### Scenario: RESEARCH_STAGE job payload passes JobPayloadSchema validation
- **WHEN** a `RESEARCH_STAGE` job is enqueued or read with `{ researchSessionId }`
- **THEN** `JobPayloadSchema.safeParse` validates the 24-hex ObjectId string and exposes typed `JobPayloadDto`

### Requirement: Phase 3 Web Push DTO contracts and channel enablement
`@buywise/dtos/alerts` and `@buywise/dtos/me` SHALL accept `WEB_PUSH` in alert channel schemas (`CreatePriceAlertSchema`, `UpdatePriceAlertSchema`) and `notifications.webPush: true` in `UpsertUserPreferenceSchema`, and SHALL export `PushSubscriptionCreateSchema`, `PushSubscriptionSchema`, `PushSubscriptionListResponseSchema`, and `VapidPublicKeyResponseSchema` along with their `z.infer` types.

#### Scenario: Creating an alert with WEB_PUSH channel validates cleanly
- **WHEN** a client submits `channels: ["IN_APP", "WEB_PUSH"]` to `CreatePriceAlertSchema`
- **THEN** Zod validation succeeds without Phase 2 rejection

#### Scenario: Updating user preferences with webPush enabled validates cleanly
- **WHEN** a client submits `notifications: { email: true, webPush: true, inApp: true }` to `UpsertUserPreferenceSchema`
- **THEN** Zod validation succeeds without Phase 2 rejection

### Requirement: Chat-sample enums and clean v2 report block contracts
`@buywise/dtos` SHALL export `ImportChannelSchema` (`OFFICIAL_DISTRIBUTOR | UNOFFICIAL_IMPORT | UNKNOWN`) and `SourceMonetizationSchema` (`NONE | AFFILIATE | SPONSORED | UNKNOWN`), add `PRICE_AGGREGATOR` to `SourceTypeSchema`, add `INFLATED_LIST_PRICE` to `ListingFlagSchema`, add `DEPENDS` to `ReportVerdictSchema` (with a required `condition` claim on the `verdict` block), and add `VARIANT_UNCLEAR`, `SOURCE_PARTIAL`, `OUT_OF_SCOPE`, `CANNOT_PREDICT`, and `CANNOT_VERIFY` to `NoticeCodeSchema`.

#### Scenario: New enums validate at runtime and export inferred types
- **WHEN** DTO schemas parse listings, sources, verdicts, or notices using the new enum values
- **THEN** Zod validation succeeds and exports matching `z.infer` types without `any`

### Requirement: Listing channel and stated update timestamp fields
`ListingSchema`, `PublicListingItemSchema`, and `ParsedPageOfferSchema` SHALL include optional `channel?: ImportChannel` and `statedUpdatedAt?: IsoDateTimeSchema` fields, while `SourceSchema` SHALL include `monetization: SourceMonetization` (defaulting to `UNKNOWN`).

#### Scenario: Aggregator-dated listing preserves statedUpdatedAt separately from lastCheckedAt
- **WHEN** a price-aggregator page states `"last updated September 2026"`
- **THEN** `statedUpdatedAt` records the stated date while `lastCheckedAt` records the crawl time

### Requirement: Clean v2 ResearchReportSchema removes legacy sections
`ResearchReportSchema` SHALL require `blocks` (`ReportBlockSchema[]`) as the sole canonical report content array (`schemaVersion: 2`) and SHALL NOT retain legacy `sections`.

#### Scenario: Report validation accepts typed blocks without sections
- **WHEN** a `ResearchReportDto` is validated against `ResearchReportSchema`
- **THEN** `blocks` and `notices` are validated directly and no `sections` field is required or emitted

### Requirement: Conversational action proposal and confirmation DTO contracts

`@buywise/dtos/research` SHALL define Zod schemas and inferred types for `ActionProposalStatusSchema` (`NEEDS_INPUT`, `READY_TO_CONFIRM`, `EXECUTED`, `CANCELLED`), discriminated-union `ProposedActionSchema`, `ActionProposalSchema`, `ConfirmResearchActionSchema`, and `CancelResearchActionSchema`, and SHALL attach optional `actionProposal` to `ResearchMessageSchema` and `PostResearchMessageResponseSchema`.

#### Scenario: Research message and follow-up response accept optional actionProposal

- **WHEN** an assistant `ResearchMessageDto` or `PostResearchMessageResponseDto` carries an `actionProposal`
- **THEN** `ResearchMessageSchema` and `PostResearchMessageResponseSchema` validate the `actionProposal` payload including `actionId`, `status`, and typed `action` fields

#### Scenario: ConfirmResearchActionSchema validates optional user overrides

- **WHEN** a client submits `POST /v1/research/:id/actions/confirm` with `actionId` and optional edited `preferencePatch` or `actionOverrides`
- **THEN** `ConfirmResearchActionSchema` validates the payload against the shared enum and money minor-unit constraints
