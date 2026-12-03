# Design

## Context

See `proposal.md` for motivation and `specs/*/spec.md` for behavioral contracts. The repository currently has `v2` `blocks` and `notices` alongside legacy `v1` `sections` in `ResearchReportSchema` and `ReportView`, and lacks the 10 domain/enum/UI refinements surfaced by the 18 chat samples.

## Goals / Non-Goals

**Goals:**
- Deliver all 10 capabilities from §19 of the chat-samples specification across `@buywise/dtos`, `apps/api`, and `apps/web` while strictly respecting `AGENTS.md` 4-layer NestJS boundaries and `@workspace/ui` (`base-nova`) composition rules.
- Remove legacy `researchReport.sections` and untyped `{{key}}` placeholder code so `schemaVersion: 2` (`blocks[]`) is the single clean path.
- Keep MongoDB Atlas M0 document sizes small: store compact `blocks` and IDs (`listingId`, `variantId`, `evidenceIds`), hydrating `sources` and `STALE_DATA` at read time.

**Non-Goals:**
- Live IMEI/NEIR API integration (BTRC has no public API; BuyWise explains the SMS/portal check and cites its source).
- Predicting future sale prices (`WAIT` requires stored `priceDaily` / `variantPriceSummary` history; otherwise emit `CANNOT_PREDICT`).
- Changing Better Auth collections or adding external caches/queues.

## Decisions

1. **Hard Cutover to `blocks` (`schemaVersion: 2`) without keeping legacy `sections`:**
   - *Rationale:* Keeping both `sections` and `blocks` in `ResearchReportSchema`, Mongoose, `applyReportGate`, and `ReportView` doubles maintenance and bloats Atlas M0 documents. Removing `sections` from DTOs, mappers, prompts, and UI leaves one canonical typed-block pipeline.
   - *Alternative considered:* Dual-write `sections` + `blocks` indefinitely — rejected per user requirement to remove legacy/deprecated code.
2. **Separate `listing.channel` (`ImportChannel`) from `listing.warranty.provider` (`WarrantyProvider`):**
   - *Rationale:* In Bangladesh, unofficial imports frequently carry a 1-year `"seller"` warranty. Conflating channel with warranty hides NEIR blocking risk.
3. **Separate `listing.statedUpdatedAt` from `capturedAtKnown` and `lastCheckedAt`:**
   - *Rationale:* Aggregators (e.g. bdstall) print `"last updated September 2026"` on the page even when individual store offers are undated. Keeping `statedUpdatedAt` lets `FreshnessStamp` / `NoticeBar` report `"about 2 months old"` accurately without pretending the crawl date is the price date.
4. **Fast-gate `OUT_OF_SCOPE` in `ResearchService.createResearch` before quota charge:**
   - *Rationale:* Non-shopping requests (e.g. `"Write my English assignment"`) should never burn Tavily quota, user daily research quota, or 9-stage worker leases. `QueryParser` returns `isOutOfScope: true`, and `createResearch` returns a `COMPLETED` session + `OUT_OF_SCOPE` notice block immediately.
5. **Typed value tokens only (`{{money:...}}`, `{{count:...}}`, `{{spec:...}}`):**
   - *Rationale:* Removes legacy untyped `{{lowest_price}}`-style placeholders from `buildVerifiedNumbersMap` and `evidence-gate.rules.ts`, using one uniform `{{kind:target}}` parser on both backend and `PriceTokenText`.

## Risks / Trade-offs

- **Existing `v1` reports in local dev DB** → Since `sections` is removed, old `v1` test documents in local dev DBs should be regenerated via `POST /v1/research/:id/regenerate` or cleared; existing unit/e2e test fixtures will be updated to `schemaVersion: 2` `blocks`.
- **LLM classification of `OUT_OF_SCOPE` and `DEPENDS`** → Mitigated by explicit Zod schema fields (`isOutOfScope`, `condition` on `verdict`) and deterministic fallbacks in `research.rules.ts`.
