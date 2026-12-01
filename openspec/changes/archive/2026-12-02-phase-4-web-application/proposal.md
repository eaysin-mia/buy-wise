# Proposal

## Why

Phase 3's backend research pipeline (`/v1/research/*`), catalog, listings, prices, and evidence endpoints are complete, but `apps/web` currently only has marketing/auth/admin shells and an outdated `features/research/` stub referencing legacy AI output schemas. Users need the Phase 4 web experience: design-system domain components, live research session creation/polling/clarification/report/follow-up Q&A views, product search, product detail pages, and multi-variant comparison.

## What Changes

- Align `apps/web/features/research/` (`lib/api.ts`, `hooks/{queries,mutations}.ts`, `utils/`) with the authoritative `@buywise/dtos/research` contracts (`ResearchSessionSchema`, `ResearchReportSchema`, `PostResearchMessageResponseSchema`, `PaginatedResearchSessionsSchema`, `PaginatedResearchMessagesSchema`, `ShareResearchResponseSchema`, clarification, cancel, regenerate, share/unshare, and delete) and add feature transport + React Query v5 hooks for `catalog`, `listings`, `prices`, and `evidence`.
- Extend `packages/ui/src/styles/globals.css` with BuyWise domain CSS tokens (evidence kinds, price status, freshness, positive/warning/danger/info) and build reusable domain components in `apps/web/components/` and `apps/web/features/*/` (`Money`, `FreshnessStamp`, `PriceStatusBadge`, `PriceBlock`, `PriceHistoryChart`, `SellerTable`, `ListingFlag`, `VariantPicker`, `SpecTable`, `SpecConflict`, `ComparisonGrid`, `ClaimKindBadge`, `EvidenceChip`, `SourceList`, `UnverifiedNote`, `AffiliateDisclosure`, `ResearchComposer`, `ResearchProgress`, `ReportView`, `VerdictBanner`, `FitCard`, `ResearchChat`, `EmptyState`, `ErrorState`, `RateLimitedState`).
- Implement Phase 4 Next.js App Router pages in `apps/web/app/`: home search entry (`/`), filtered search (`/search`), product detail (`/p/[slug]`), side-by-side comparison (`/compare`), research history (`/research`), live research session & report (`/research/[id]`), public shared report (`/research/share/[token]`), plus dynamic `/sitemap.xml` and `/robots.txt` rules.
- Update `PLAN.md` Phase 4 checkboxes upon completion.

## Capabilities

### New Capabilities
- `web/domain-ui-and-tokens`: BuyWise semantic domain tokens in `@workspace/ui` and reusable evidence-aware pricing, spec, seller, comparison, and research UI components in `apps/web`.
- `web/research-and-discovery-pages`: Interactive Next.js App Router pages for home search, filtered product search, product detail (answer order, 301 canonical merge redirect, JSON-LD), URL-synced comparison grid (`/compare`), research history (`/research`), live research session/clarification/report/follow-up Q&A (`/research/[id]`), public shared reports (`/research/share/[token]`), and SEO sitemap/robots metadata.

### Modified Capabilities
- `web-api-transport`: Align `features/research/lib/api.ts` and React Query hooks with `@buywise/dtos/research` (`ResearchReportSchema`, `PostResearchMessageResponseSchema`, session lifecycle endpoints) and add Zod-validated feature fetchers/hooks for catalog, listings, prices, and evidence.

## Impact

- **`packages/ui`:** `src/styles/globals.css` (domain semantic tokens in `:root`, `.dark`, `@theme inline`).
- **`apps/web`:** `features/{research,catalog,listings,prices,evidence}/`, `components/` (domain primitives), `app/{(marketing)/page,search,p/[slug],compare,research,research/[id],research/share/[token],sitemap,robots}.ts(x)`, unit/component tests (`vitest`) and Playwright E2E coverage (`apps/web/e2e/`).
- **Docs:** `PLAN.md` Phase 4 checkboxes.
