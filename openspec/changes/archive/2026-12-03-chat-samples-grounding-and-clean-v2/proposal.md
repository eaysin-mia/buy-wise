# Proposal

## Why

BuyWise's current research pipeline and data model do not yet handle the real-world edge cases exposed in our 18 chat samples: Bangladesh official-vs-unofficial import channels, undated vs aggregator-stated timestamps, inflated list prices, conditional ("it depends") verdicts, aggregator/affiliate source transparency, 4G/5G variant ambiguity, partial/unreadable source pages, EMI facts-only responses, and out-of-scope query gating. At the same time, keeping legacy `v1` report `sections` alongside `v2` `blocks` duplicates storage and UI code. This change implements all 10 schema/behaviour gaps from the chat samples and removes legacy `v1` report scaffolding so the system stays clean, deterministic, and Atlas M0-safe.

## What Changes

- **Clean `v2` Typed Block Contract (BREAKING):** Remove legacy `researchReport.sections` from `ResearchReportSchema`, Mongoose `researchReport` schema/mapper/repository, `ReportView`, and `research-session-client.tsx` copy logic; standardize all synthesized reports on typed `blocks` (`schemaVersion: 2`) with typed value tokens (`{{money:...}}`, `{{count:...}}`, `{{spec:...}}`) and read-time `sources` / `STALE_DATA` hydration.
- **Import Channel, Stated Freshness & Inflated List Price (`commerce/sellers-and-listings`):**
  - Add `ImportChannel` (`OFFICIAL_DISTRIBUTOR | UNOFFICIAL_IMPORT | UNKNOWN`) to `listing.channel` (distinct from `WarrantyProvider`).
  - Add `listing.statedUpdatedAt` (from aggregator `"last updated"` text) alongside `capturedAtKnown` and `lastCheckedAt`.
  - Add `INFLATED_LIST_PRICE` to `ListingFlag` and prohibit UI `"% off"` discount badges.
- **Aggregator & Monetization Source Metadata (`ingestion/sources-and-runs`):**
  - Add `PRICE_AGGREGATOR` to `SourceType` (for list/blog aggregators like MobileDokan and bdstall, weighted lower-confidence than live seller pages).
  - Add `source.monetization` (`NONE | AFFILIATE | SPONSORED | UNKNOWN`) surfaced on `EvidenceChip` and `SourceList`.
- **Conditional Verdicts, Variant Options, Out-of-Scope & Decline Notices (`ai-provider-and-gating`, `research/session-and-orchestration`):**
  - Add `DEPENDS` to `ReportVerdict` with a required `condition` claim on the `verdict` block.
  - Add `VARIANT_UNCLEAR`, `SOURCE_PARTIAL`, `OUT_OF_SCOPE`, `CANNOT_PREDICT`, and `CANNOT_VERIFY` to `NoticeCode`.
  - Add `connectivity` option support in `productVariant.options` and surface `VARIANT_UNCLEAR` when a phone listing omits 4G/5G.
  - Fast-gate `OUT_OF_SCOPE` queries in `QueryParser` / `ResearchService.createResearch` before quota charge or 9-stage orchestration.
  - Add deterministic prompt + Evidence Gate rules for financial/EMI facts-only replies (`AI_DERIVED` arithmetic disclosure) and contradiction `conflict` blocks.
- **UI Alignment (`web/research-and-discovery-pages`):**
  - Extend `VerdictBanner` (`DEPENDS`), `NoticeBar` (new `NoticeCode`s), `EvidenceChip` / `SourceList` (`monetization`), `FreshnessStamp` (`statedUpdatedAt` vs `capturedAtKnown`), and remove legacy `sections` rendering in `ReportView`.

## Capabilities

### New Capabilities

<!-- None: all changes extend existing system capabilities. -->

### Modified Capabilities

- `shared-dto-contracts`: Add `ImportChannel`, `SourceMonetization`, `PRICE_AGGREGATOR`, `INFLATED_LIST_PRICE`, `DEPENDS` verdict, 5 new `NoticeCode` values, `listing.channel` & `listing.statedUpdatedAt`, and remove legacy `sections` from `ResearchReportSchema`.
- `commerce/sellers-and-listings`: Persist `listing.channel` and `listing.statedUpdatedAt`, detect `INFLATED_LIST_PRICE`, and enforce no `"% off"` UI rendering.
- `ingestion/sources-and-runs`: Classify `PRICE_AGGREGATOR` sources and persist `source.monetization`.
- `ai-provider-and-gating`: Support `OUT_OF_SCOPE` fast classification, `DEPENDS` verdict with `condition` claim, `AI_DERIVED` EMI/math facts-only rules, and remove legacy untyped `{{key}}` placeholder generation.
- `research/session-and-orchestration`: Fast-gate `OUT_OF_SCOPE` queries without charging quota, emit `VARIANT_UNCLEAR` / `SOURCE_PARTIAL` / `CANNOT_PREDICT` / `CANNOT_VERIFY` notices and `conflict` blocks, and persist only `blocks` (`schemaVersion: 2`).
- `web/research-and-discovery-pages`: Render `DEPENDS` verdicts, `NoticeBar` codes, `source.monetization` badges, `statedUpdatedAt` freshness, and clean `blocks`-only `ReportView`.

## Impact

- **Packages:** `packages/dtos` (`enums.ts`, `research.enums.ts`, `research.dto.ts`, `listings.dto.ts`, `sources.dto.ts`, `research-synthesizer.dto.ts`, `query-parser.dto.ts`)
- **Backend (`apps/api`):** `modules/ai`, `modules/ingestion`, `modules/listings`, `modules/catalog`, `modules/research` (schemas, mappers, rules, prompts, orchestrator, service, unit & e2e tests)
- **Frontend (`apps/web`):** `VerdictBanner`, `NoticeBar`, `EvidenceChip`, `SourceList`, `FreshnessStamp`, `ReportView`, `research-session-client.tsx`, and unit tests
