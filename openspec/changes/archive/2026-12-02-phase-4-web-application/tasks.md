# Tasks

## 1. Design Tokens & Localized Copy Dictionary

- [x] 1.1 Extend `packages/ui/src/styles/globals.css` (`:root`, `.dark`, `@theme inline`) with missing BuyWise semantic tokens (`--kind-*`, `--price-*`, `--fresh`/`--aging`/`--stale`, `-subtle` tints alongside existing `--success`/`--warning`/`--info`/`--destructive`) while keeping `packages/ui` a pure leaf package, and add localized UI copy dictionary (`apps/web/constants/messages.ts`) + money formatting helper (`apps/web/utils/format-money.ts`).

## 2. Backend Search & Compare APIs + Typed Web Transport

- [x] 2.0 Add `SearchProductsQuerySchema`/`SearchProductsResponseSchema` and `CompareQuerySchema`/`CompareResponseSchema` in `@buywise/dtos/catalog`, implement `GET /v1/search` in `CatalogModule` (`CatalogController`/`CatalogService`/`ProductRepository`) and `CompareModule` (`apps/api/src/modules/compare/` above `CatalogModule`, `EvidenceModule`, and `PricesModule` for `GET /v1/compare`), register `CompareModule` in `AppModule`, update `docs/ARCHITECTURE.md`, and verify `apps/api` unit + `architecture-boundaries.spec.ts` tests pass.
- [x] 2.1 Update `apps/web/features/research/{lib/api.ts,hooks/queries.ts,hooks/mutations.ts,utils/research.utils.ts}` to match `@buywise/dtos/research` (`ResearchSessionSchema`, `ResearchReportSchema`, `PostResearchMessageResponseSchema`, `PaginatedResearchSessionsSchema`, `PaginatedResearchMessagesSchema`, `ShareResearchResponseSchema`, clarification/cancel/regenerate/share/unshare/delete, and 2s polling while `QUEUED`/`RUNNING`).
- [x] 2.2 Implement Zod-validated `lib/api.ts` fetchers and TanStack Query v5 `queryOptions()` + `*Keys` factories (no manual `useQuery<T>` generics, `API_ROUTES` only) for `apps/web/features/catalog/`, `apps/web/features/listings/`, `apps/web/features/prices/`, and `apps/web/features/evidence/`, plus Vitest unit tests for DTO parsing and error handling.

## 3. Shared Domain Primitives & Data Visualization Components

- [x] 3.1 Build core evidence, pricing, and state components in `apps/web/components/` composing `@workspace/ui` primitives (`StatusState`, `Empty`, `Alert`, `Badge`, `Popover`, `Card`, `Tooltip`, `gap-*`, `size-*`, `render` triggers, `data-icon`): `Money`, `FreshnessStamp`, `PriceStatusBadge`, `ClaimKindBadge`, `EvidenceChip`, `SourceList`, `UnverifiedNote`, `AffiliateDisclosure`, `EmptyState`, `ErrorState`, and `RateLimitedState`.
- [x] 3.2 Run `modern-web-guidance` checks for responsive tables/dialogs/tabs/a11y, then build `PriceBlock` (`StatCard`), `PriceHistoryChart` (`@workspace/ui/components/chart` Recharts line chart, `ToggleGroup` `30d`/`90d`/`365d`/`all` switcher, gap handling, summary/table fallback, `INSUFFICIENT_DATA` -> `UnverifiedNote`), `SellerTable` (`@tanstack/react-table` + `DataTable`/`Table`, sort by price/total, `ListingFlag`, affiliate disclosure, `/v1/out/:id` links), `VariantPicker`, `SpecTable` (`DescriptionList`), `SpecConflict`, and `ComparisonGrid` (up to 3 variants, sticky header, `specDefinition.direction` highlighting).

## 4. Research UI Components

- [x] 4.1 Build `ResearchComposer` (using `InputGroup` + `InputGroupTextarea` + `InputGroupAddon` + `Popover` + `CommandGroup` + mobile bottom `Sheet` with `SheetTitle` and `44px` tap targets; leading `@` product/variant mentions via `GET /v1/search` and deterministic `/` slash actions `/compare`, `/alternatives`, `/prices`, `/specs`, `/reviews`, `/refresh`, `/url`) and `ResearchProgress` (composing `Trace`/`TraceLine` + `Skeleton` + 2s polling + `FieldGroup`/`Field` for `NEEDS_CLARIFICATION`).
- [x] 4.2 Build `VerdictBanner`, `FitCard`, `ReportView` (full `Card` composition, section order, `UNVERIFIED` claim handling, `Alert` stale banner on older `schemaVersion` or past `staleAfter`, share/regenerate controls with `Spinner` + `data-icon`), and `ResearchChat` (composing `MessageScroller`, `Message`, `Bubble`, `Marker`, `Trace`, inline `EvidenceChip`s, `ClaimKindBadge`, `RateLimitedState`, plus Vitest/Testing Library component tests).

## 5. App Router Pages, SEO & Verification

- [x] 5.1 Implement RSC-first pages with `"use client"` isolated to interactive leaves: `/` home search & 4 entry cards, `/search` (category/query filtering, mobile `Sheet` + `FieldGroup` filters, unsupported-category `EmptyState`), `/p/[slug]` (answer order, merged-product `301` `permanentRedirect`, canonical tag, JSON-LD `Product` structured data, `"Add to Compare"`), and `/compare` (URL `?variantIds=` state, max 3 variants).
- [x] 5.2 Implement `/research` (cursor-paginated session history), `/research/[id]` (progress -> clarification -> report -> follow-up chat), `/research/share/[token]` (public read-only report), and verify `/sitemap.xml` & `/robots.txt` rules.
- [x] 5.3 Update `PLAN.md` Phase 4 checkboxes, add Vitest + Playwright smoke coverage in `apps/web`, and run `pnpm build`, `pnpm typecheck`, `pnpm lint`, and `pnpm test` across the monorepo with zero errors.
