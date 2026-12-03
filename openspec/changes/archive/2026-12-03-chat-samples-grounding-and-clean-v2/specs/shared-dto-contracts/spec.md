# Spec Delta

## ADDED Requirements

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
