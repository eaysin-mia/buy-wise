# Tasks

## 1. Shared DTO Contracts (`packages/dtos`)

- [x] 1.1 Add `ImportChannelSchema`, `SourceMonetizationSchema`, `PRICE_AGGREGATOR` (`SourceTypeSchema`), and `INFLATED_LIST_PRICE` (`ListingFlagSchema`) in `packages/dtos/src/enums.ts`; verify with `pnpm --filter @buywise/dtos build && pnpm --filter @buywise/dtos typecheck`.
- [x] 1.2 Add `DEPENDS` to `ReportVerdictSchema` and `VARIANT_UNCLEAR`, `SOURCE_PARTIAL`, `OUT_OF_SCOPE`, `CANNOT_PREDICT`, `CANNOT_VERIFY` to `NoticeCodeSchema` in `packages/dtos/src/research/research.enums.ts`; verify build & typecheck.
- [x] 1.3 Add `channel` and `statedUpdatedAt` to listing/offer DTOs (`listings.dto.ts`, `sources.dto.ts`), `monetization` to `SourceSchema`, `isOutOfScope` to `QueryIntentSchema`, `condition` claim to `verdict` block, and remove legacy `sections` from `ResearchReportSchema`; verify `pnpm --filter @buywise/dtos build && pnpm --filter @buywise/dtos typecheck`.

## 2. Ingestion, Listings & Catalog (`apps/api`)

- [x] 2.1 Persist `listing.channel` (`ImportChannel`) and `listing.statedUpdatedAt` in `listing.schema.ts` and `listing.mapper.ts`, and implement `INFLATED_LIST_PRICE` detection in listing domain rules with unit tests verifying `listPriceMinor > priceMinor * 1.25`.
- [x] 2.2 Classify `PRICE_AGGREGATOR` sources and persist `source.monetization` (`NONE | AFFILIATE | SPONSORED | UNKNOWN`) in `source.schema.ts`, `source.mapper.ts`, `source.rules.ts`, and `sources.service.ts`; verify with `sources.service.spec.ts` and `jsonld-product.parser.spec.ts`.

## 3. AI Prompts, Evidence Gate & Research Orchestration (`apps/api`)

- [x] 3.1 Update `query-parser.prompt.ts` for `isOutOfScope` classification and update `research-synthesizer.prompt.ts` for `DEPENDS` verdicts (with `condition` claim), `AI_DERIVED` EMI/math facts-only rules, and typed tokens only (`{{money:...}}`, `{{count:...}}`, `{{spec:...}}`); verify with `prompt-contracts.spec.ts`.
- [x] 3.2 Remove legacy untyped `{{key}}` fallback and legacy `sections` handling from `evidence-gate.rules.ts` and `research-report.{schema,mapper,repository}.ts`; verify with `evidence-gate.rules.spec.ts`.
- [x] 3.3 Implement `OUT_OF_SCOPE` fast-gate in `ResearchService.createResearch` (returns `COMPLETED` with `OUT_OF_SCOPE` notice and zero quota charge), and emit `VARIANT_UNCLEAR`, `SOURCE_PARTIAL`, `CANNOT_PREDICT`, `CANNOT_VERIFY`, and contradiction `conflict` blocks in `research.rules.ts` / `research-orchestrator.service.ts`; verify with `research.rules.spec.ts` and `research.service.spec.ts`.

## 4. Clean v2 Frontend UI (`apps/web`)

- [x] 4.1 Update `VerdictBanner` to render `DEPENDS` with its `condition` claim, `NoticeBar` for all new `NoticeCode`s, `EvidenceChip` / `SourceList` for `monetization` badges, and `FreshnessStamp` for `statedUpdatedAt` vs `capturedAtKnown`.
- [x] 4.2 Remove all legacy `report.sections` rendering and fallback code from `ReportView` and `research-session-client.tsx` so `blocks` (`schemaVersion: 2`) is the sole rendering path; verify with `pnpm --filter web typecheck && pnpm --filter web test`.

## 5. End-to-End Integration & Docs Sync

- [x] 5.1 Update `docs/DATA_MODEL.md`, `docs/API_SPEC.md`, `docs/DESIGN.md`, and `PLAN.md` to reflect the clean `v2` schema and §19 enums/notices.
- [x] 5.2 Add comprehensive NestJS Supertest E2E tests in `apps/api/test/` covering all chat-sample HTTP flows and edge cases (`NEEDS_CLARIFICATION` 0-quota, `OUT_OF_SCOPE` 0-quota, `DEPENDS` verdict + `condition`, `INFLATED_LIST_PRICE`, `VARIANT_UNCLEAR`, `SOURCE_PARTIAL`, `CANNOT_PREDICT`, `CANNOT_VERIFY`, `conflict` block, prompt-injected seller page `ABNORMAL_LISTING_DATA`, Banglish→Bangla matching, and malformed ObjectId `400`), plus a reproducible local `curl` smoke script for `localhost:3001`.
- [x] 5.3 Run `pnpm build && pnpm typecheck && pnpm lint && pnpm test && pnpm --filter api test:e2e` and confirm zero errors across all packages.
