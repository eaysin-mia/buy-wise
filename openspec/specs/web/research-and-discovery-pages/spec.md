# web/research-and-discovery-pages Specification

## Purpose

Delivers the interactive BuyWise Next.js App Router pages for product discovery, product research reports, side-by-side variant comparison, research session management, public shared reports, and SEO metadata.

## Requirements

### Requirement: Home, filtered search, and URL-synced comparison pages

`apps/web/app/` SHALL implement `/` (`"What are you looking to buy?"` composer and 6 core BuyWise capability cards), `/search` (category/query filtering with mobile filter `Sheet` and unsupported-category `EmptyState`), and `/compare` (`ComparisonGrid` for up to 3 variants stored strictly in `?variantIds=` URL search params).

#### Scenario: Landing page bottom cards explain all core BuyWise capabilities

- **WHEN** a user views `/`
- **THEN** `HomeResearchHero` renders a 3x2 capability card grid covering Evidence-Backed Reports, Price History & Discounts, Price Drop Alerts & Notifications, Side-by-Side Comparison, Personalized Fit & Preferences, and Smart Alternatives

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

### Requirement: Marketing header displays BuyWise brand, public navigation, and no template search bar

`SiteHeader` SHALL render a `BuyWise` brand link to `/`, public navigation items (`Search`, `Research`, `Compare`) in `MainNav` and `MobileNav`, `ModeSwitcher`, and `HeaderUser`, without rendering the template `"Search documentation..."` `CommandMenu` input.

#### Scenario: Marketing header omits redundant search bar and Home text link

- **WHEN** a user visits `/` or any `(marketing)` route
- **THEN** `SiteHeader` displays the `BuyWise` brand link to `/`, navigation links (`Search`, `Research`, `Compare`), theme toggle, and user auth control without a `"Search documentation..."` search bar

### Requirement: ResearchComposer renders slash actions as removable pills with deterministic cursor placement

`ResearchComposer` SHALL strip the `/trigger` fragment atomically when a slash action is selected, render the selected action as a removable pill (`Badge`) with a clear description and dynamic textarea placeholder hint, guard `Enter` during IME composition, and keep the caret positioned at the exact edit offset (never jumping to index `0`).

#### Scenario: Selecting a slash action preserves caret position after remaining text

- **WHEN** a user types `/alternatives` (or `/quick`) in `ResearchComposer` and selects the action via `Enter`, `Tab`, or mouse click
- **THEN** the `/alternatives` trigger is removed, an `Alternatives` action pill is shown with a prompt hint placeholder, and the textarea caret stays at the insertion point so subsequent typing appends cleanly

#### Scenario: Submitting with an active action pill sends structured mode without raw slash text

- **WHEN** a user selects `/alternatives`, types `"Sony WH-1000XM5"`, and submits on `/` or `/research`
- **THEN** `onSubmit` receives `rawInput: "Sony WH-1000XM5"` and `mode: "ALTERNATIVES"` (not `"/alternatives Sony WH-1000XM5"`)

#### Scenario: Compare action with attached mentions and empty text opens comparison view

- **WHEN** a user has 2–3 `@mention` variants attached, activates `/compare`, and submits with empty textarea text on `/` or `/research`
- **THEN** the composer routes directly to `/compare?variantIds=...` without requiring extra prompt text

### Requirement: Landing page transitions promptly to research workspace and gates second guest prompt with sign-in

`HomeResearchHero` and `ResearchHistoryClient` SHALL prefetch `/research`, reuse already-loaded client session state before calling `getSession()`, redirect immediately to `/research/[id]` upon receiving `202 { id }`, and gate a 2nd anonymous guest prompt with a sign-in/sign-up card while preserving the unsent draft across `/auth/*` and defaulting post-login `redirectTo` to `/research`.

#### Scenario: Anonymous guest attempting a second prompt sees sign-in upgrade prompt with draft preservation

- **WHEN** an anonymous guest who has already used their 1 free research prompt submits a 2nd prompt on `/` or `/research`
- **THEN** the UI saves the unsent draft in `sessionStorage`, presents sign-in/sign-up actions linking to `/auth/sign-in?redirectTo=...` and `/auth/sign-up?redirectTo=...`, and restores the draft in `ResearchComposer` after authentication

#### Scenario: Auth pages inform anonymous guests that their previous research will be saved

- **WHEN** an anonymous guest opens `/auth/sign-in` or `/auth/sign-up`
- **THEN** the page displays a clear notice that their previous research session will be saved to their account and redirects to `redirectTo` (or `/research` by default) upon completion
