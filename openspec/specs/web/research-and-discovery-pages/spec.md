# web/research-and-discovery-pages Specification

## Purpose

Delivers the interactive BuyWise Next.js App Router pages for product discovery, product research reports, side-by-side variant comparison, research session management, public shared reports, and SEO metadata.

## Requirements

### Requirement: Home, filtered search, and URL-synced comparison pages
`apps/web/app/` SHALL implement `/` (`"What are you looking to buy?"` composer and 4 entry cards), `/search` (category/query filtering with mobile filter `Sheet` and unsupported-category `EmptyState`), and `/compare` (`ComparisonGrid` for up to 3 variants stored strictly in `?variantIds=` URL search params).

#### Scenario: Unsupported category search shows focused EmptyState
- **WHEN** a search returns zero results for an unsupported category
- **THEN** `/search` renders `EmptyState` stating BuyWise currently focuses on Smartphones, Laptops, and Audio

#### Scenario: Comparison basket persists in ?variantIds= query params up to 3 variants
- **WHEN** a user adds variants to compare from `/p/[slug]` or swaps slots in `/compare`
- **THEN** `/compare?variantIds=a,b,c` updates URL search parameters without using localStorage or sessionStorage

### Requirement: Product detail page follows answer order, handles merge redirects, and outputs JSON-LD
`/p/[slug]` SHALL render product data in `DESIGN.md` §2 answer order, set canonical metadata with JSON-LD `Product` structured data, and perform a server-side `301` redirect when `GET /v1/products/:idOrSlug` returns `{ redirectTo }`.

#### Scenario: Merged product slug triggers canonical redirect
- **WHEN** a request visits `/p/[slug]` for a merged product returning `{ redirectTo }`
- **THEN** Next.js issues a permanent redirect to `/p/<redirectTo>` before rendering

### Requirement: Research history, live session workflow, and public shared report pages
`apps/web/app/` SHALL implement `/research` (cursor-paginated session history), `/research/[id]` (live `ResearchProgress`, skippable `NEEDS_CLARIFICATION` form, `ReportView`, share toggle, regenerate/cancel actions, and `ResearchChat`), and `/research/share/[token]` (public read-only `ReportView`).

#### Scenario: Live research session transitions from polling progress to report and chat
- **WHEN** a user opens `/research/[id]` for a `QUEUED` or `RUNNING` session
- **THEN** `ResearchProgress` polls every 2 seconds until `COMPLETED` or `PARTIAL`, then renders `ReportView` and `ResearchChat`

### Requirement: Dynamic sitemap and robots rules index public catalog and exclude private routes
`apps/web/app/sitemap.ts` and `apps/web/app/robots.ts` SHALL expose public `/p/[slug]` and `/search` routes while excluding `/admin/*`, `/api/*`, `/internal/*`, `/research/*`, `/settings/*`, and `/watchlist`.

#### Scenario: Robots and sitemap protect private and internal paths
- **WHEN** `/robots.txt` or `/sitemap.xml` is requested
- **THEN** `/robots.txt` disallows `/admin/`, `/api/`, `/internal/`, `/research/`, and `/watchlist/`, and `/sitemap.xml` lists active public catalog pages

### Requirement: Render DEPENDS verdict, monetization badges, stated freshness, and new notice codes
`VerdictBanner` SHALL render `DEPENDS` with its `condition` claim. `NoticeBar` SHALL render `VARIANT_UNCLEAR`, `SOURCE_PARTIAL`, `OUT_OF_SCOPE`, `CANNOT_PREDICT`, and `CANNOT_VERIFY`. `EvidenceChip` and `SourceList` SHALL display `monetization` badges (`Affiliate list` / `Sponsored`) when applicable. `FreshnessStamp` SHALL display `statedUpdatedAt` age when available alongside `capturedAtKnown === false` (`unknown`) handling.

#### Scenario: DEPENDS verdict displays the deciding condition
- **WHEN** a report has `verdict: "DEPENDS"` and a `condition` claim
- **THEN** `VerdictBanner` displays the condition headline prominently without declaring a universal winner

### Requirement: Clean v2 blocks-only ReportView without legacy sections fallback
`ReportView` and report copy actions SHALL render solely from `report.blocks` (`schemaVersion: 2`), removing legacy `report.sections` rendering and `% off` discount badges.

#### Scenario: ReportView renders typed blocks cleanly
- **WHEN** a `ResearchReportDto` is rendered in `/research/[id]` or `/research/share/[token]`
- **THEN** `ReportView` renders `blocks` (`notice`, `verdict`, `summary`, `price`, `sellers`, `specs`, `conflict`, `issues`, `alternatives`, `fit`, `needs_check`, `followups`) directly

### Requirement: ReportView adapts layout for meta-help and mode-specific reports
`ReportView` SHALL render a clean capability overview with clickable starter prompts for `META_HELP` reports, and SHALL tailor section prominence for `QUICK` (price-first) and `COMPARE` (comparison-first) reports without stacking redundant alert banners.

#### Scenario: Meta-help report renders guidance without shopping verdict banners
- **WHEN** `ReportView` renders a report generated for a `META_HELP` query
- **THEN** it displays the capability explanation and clickable starter prompts without `Insufficient Data` or stale-snapshot warning alerts

### Requirement: ResearchChat streams follow-up assistant replies in real time
`ResearchChat` and its follow-up mutation hook SHALL consume `POST /v1/research/:id/messages/stream` via SSE to render assistant text progressively as chunks arrive, replacing the streaming buffer with the persisted `ResearchMessageDto` and `EvidenceChip` citations on the `done` event.

#### Scenario: Streaming follow-up renders progressively and attaches evidence chips
- **WHEN** a user submits a follow-up question in `/research/[id]`
- **THEN** `ResearchChat` displays incoming text deltas immediately and renders verified `EvidenceChip` badges once the `done` event arrives
