# BuyWise — Design System & UI Specification (`docs/DESIGN.md`)

Single source of truth for UI tokens (`packages/ui/src/styles/globals.css`), shared UI primitives (`@workspace/ui`), domain components (`apps/web/components/`, `apps/web/features/`), page routes (`apps/web/app/`), and accessibility rules.

---

## 1. Stack & Structure

| Layer          | Choice                                 | Notes                                                                                                      |
| :------------- | :------------------------------------- | :--------------------------------------------------------------------------------------------------------- |
| **Styling**    | Tailwind CSS v4 (`4.3.x`)              | CSS-first `@theme` config in `apps/web`; no `tailwind.config.js`.                                          |
| **Components** | `@workspace/ui` (`packages/ui`) + `apps/web` | Base shadcn/ui, ReUI, Better Auth UI, and chat primitives live in `packages/ui/src/components/` (`@workspace/ui/components/*`). Domain components live in `apps/web/components/` and `apps/web/features/<module>/`. |
| **Primitives** | Base UI (`@base-ui/react`)            | `style: "base-nova"`, `iconLibrary: "lucide"`, `baseColor: "neutral"` in `packages/ui/components.json` and `apps/web/components.json`. Use `render` prop for custom triggers (not `asChild`). |
| **Icons**      | `lucide-react`                         | `iconLibrary: "lucide"`.                                                                                   |
| **Charts**     | Recharts (via `@workspace/ui/components/chart`) | Used for `PriceHistoryChart`.                                                                              |
| **Forms**      | `react-hook-form` + Zod + `Field`      | Reuse schemas from `@buywise/dtos`; compose forms with `FieldGroup` / `Field` from `@workspace/ui/components/field`. |
| **Tables**     | TanStack Table (`@tanstack/react-table`) | Used for comparison, seller listings, and admin views (with `@workspace/ui/components/table` / `data-grid`). |
| **Dark Mode**  | `.dark` class + CSS variables          | `cssVariables: true` in `components.json`; `ThemeProvider` in `apps/web` + tokens in `packages/ui/src/styles/globals.css`. |
| **Data Fetching** | `lib/api-client.ts` · `lib/api-server.ts` · `lib/query-client.ts` | `api-client.ts` for Client Components (same-origin rewrites); `api-server.ts` (`server-only`) for Server Components. `features/<module>/lib/api.ts`, `features/<module>/hooks/{queries.ts,mutations.ts}`, and `features/<module>/utils/` hold Zod-validated fetch functions, TanStack Query v5 hooks, and feature helpers. |

---

## 2. UI Principles (from PRD §34–35)

1. **Answer order:** What is it → Current price & status → Where to buy → Quick summary & pros/concerns → Alternatives → Review intelligence → Specifications → Price history → Warranty → Detailed evidence. Never open with a raw spec dump.
2. **Never fake certainty:** Unknown values render as `"Information not verified"` (`UnverifiedNote`), never as a dash or guessed value.
3. **Attribution on every claim:** Show `ClaimKindBadge` (`SOURCE_CLAIM`, `INDEPENDENT_MEASUREMENT`, `USER_OPINION`, `COMMUNITY_OPINION`, `SYSTEM_OBSERVATION`, `AI_DERIVED`).
4. **Freshness visibility:** Prices and reviews always display `lastCheckedAt` via `FreshnessStamp`.
5. **Mobile-first:** Single column on mobile, bottom `Sheet` for filters, minimum `44px` tap targets.
6. **No universal winner banners:** Verdicts are `BUY_NOW`, `WAIT`, `CONSIDER_ALTERNATIVES`, or `INSUFFICIENT_DATA`, always paired with explicit trade-offs.
7. **Affiliate disclosure:** Disclose whenever `listing.isAffiliate === true`; affiliate status never affects ranking or wording.

---

## 3. Design Tokens & Theming

Defined once in `packages/ui/src/styles/globals.css` (exported as `@workspace/ui/globals.css` and imported in `apps/web/app/layout.tsx`) as Tailwind v4 `@theme inline` + `:root` / `.dark` CSS variables. Use semantic tokens only—never raw colors in components.

- **Shadcn Theme Generator:** Base theme variables (`--background`, `--foreground`, `--primary`, `--secondary`, `--muted`, `--accent`, `--destructive`, `--success`, `--warning`, `--info`, `--border`, `--input`, `--ring`, `--radius`, `--chart-1..5`, `--sidebar-*`) live in `packages/ui/src/styles/globals.css`. Updating the theme later via the shadcn theme generator (or `pnpm dlx shadcn@latest apply <code> --only theme,font` in `packages/ui`) updates all apps without modifying components.
- **BuyWise Domain Tokens:** Extend `:root`, `.dark`, and `@theme inline` in `packages/ui/src/styles/globals.css` with the domain tokens below:

| Group                | Tokens                                                                                                            |
| :------------------- | :---------------------------------------------------------------------------------------------------------------- |
| **Surface & Text**   | `--background`, `--foreground`, `--card`, `--muted`, `--muted-foreground`, `--border`, `--ring`                   |
| **Brand**            | `--primary`, `--primary-foreground`, `--accent`                                                                   |
| **Status**           | `--positive`, `--warning`, `--danger`, `--info` (each with `-foreground` and `-subtle`)                           |
| **Evidence Kind**    | `--kind-source-claim`, `--kind-measured`, `--kind-user-opinion`, `--kind-community`, `--kind-system`, `--kind-ai` |
| **Price Status**     | `--price-historical-low`, `--price-near-low`, `--price-typical`, `--price-above`, `--price-unknown`               |
| **Freshness**        | `--fresh`, `--aging`, `--stale`                                                                                   |
| **Radius & Spacing** | `--radius` (shadcn), `4px` Tailwind spacing scale                                                                 |

_Rule:_ Color must never be the sole indicator—always pair status colors with an icon and text label.

---

## 4. Typography & Localization

- Self-host fonts via `next/font`: one Latin sans for UI/numbers + a Bengali-capable fallback (for `৳` and Bengali text).
- Format currency via `Intl.NumberFormat` from `{ amountMinor, currency }` using the exponent table in `@buywise/dtos`.
- Store/transmit dates in UTC; format in the user's local timezone on display.
- Keep all UI copy in a message dictionary from day one (English first, Bengali-ready).

---

## 5. Component Inventory (`@workspace/ui`, `apps/web/components/` & `features/`)

### Base `@workspace/ui` Primitives (`packages/ui/src/components/`)

Already installed in `@workspace/ui` (`base-nova` / Base UI): `Button`, `Input`, `InputGroup`, `Textarea`, `Select`, `Combobox`, `Checkbox`, `Switch`, `Slider`, `ToggleGroup`, `Field` (`FieldGroup`, `FieldLabel`, `FieldDescription`), `Tabs`, `Accordion`, `Card`, `Badge`, `Dialog`, `Sheet`, `Popover`, `Tooltip`, `DropdownMenu`, `Table`, `DataGrid` / `DataTable`, `Skeleton`, `Spinner`, `Progress`, `Alert`, `AlertDialog`, `Empty`, `Separator`, `Kbd`, `Toast` / `Sonner`, `Pagination`, `Breadcrumb`, `Command`, `Chart`, chat primitives (`MessageScroller`, `Message`, `Bubble`, `Marker`, `Trace`, `Attachment`), `Questionnaire`, and Better Auth UI (`auth/*`). Add new primitives to `packages/ui` via `pnpm dlx shadcn@latest add <component>` from `packages/ui` — never modify installed `@workspace/ui` primitives for feature-specific behavior; compose them in `apps/web`.

### `shadcn` (`base-nova`) Composition Rules

- **No custom CSS or hand-rolled primitives:** Always compose `@workspace/ui` components (`Empty`, `Alert`, `Separator`, `Skeleton`, `InputGroup`, `Questionnaire`, `Trace`, `MessageScroller`, `Bubble`) with semantic tokens.
- **Base UI triggers & Select:** Use `render` prop (never `asChild`), and pass `items` + `value={selected || null}` to `<Select>` so placeholders render cleanly without leaking sentinel values.
- **Layout & icons:** Use `flex`/`gap-*` (never `space-y-*`/`space-x-*`), `size-*` for equal width/height, `data-icon` on button icons, no manual `size-*` on icons inside `@workspace/ui` components, and no manual `z-index` on overlays (`Popover`, `Dialog`, `Sheet`, `DropdownMenu`).
- **App shell consistency:** `(app)` pages use `<AppHeader>` + `<AppContent>` (or full-height `flex-col overflow-hidden` `<AppHeader>` + `<MessageScroller>` + pinned bottom composer for `/research` and `/research/[id]`). Use `DataTable` (`data-table.tsx`) only for dense tabular views (e.g. admin tables), not for catalog card search (`/search`).

### Domain Components

Each maps directly to DTO types in `@buywise/dtos`:

| Component                                      | Contract / Data                   | Behavior                                                                                                                         |
| :--------------------------------------------- | :-------------------------------- | :------------------------------------------------------------------------------------------------------------------------------- |
| `Money`                                        | `{ amountMinor, currency }`       | Locale-formatted price; optional "total with shipping" variant.                                                                  |
| `FreshnessStamp`                               | `lastCheckedAt`, `capturedAtKnown` | Relative age; color shifts across fresh/aging/stale thresholds; shows `unknown` badge when `capturedAtKnown === false` (retailer page had no date) and warns when stale. |
| `PriceStatusBadge`                             | `PriceStatus`                     | `AT_HISTORICAL_LOW`, `NEAR_LOW`, `TYPICAL`, `ABOVE_TYPICAL`; `INSUFFICIENT_DATA` → `"Not enough history yet"`.                   |
| `PriceBlock`                                   | `variantPriceSummary`             | Lowest price, seller, 7d/30d/90d change %, `PriceStatusBadge`, `FreshnessStamp`.                                                 |
| `PriceHistoryChart`                            | `priceDaily[]`                    | Recharts line chart, range switcher (`30d`, `90d`, `365d`, `all`), handles data gaps, hover shows seller & date. When `variantPriceSummary.status = INSUFFICIENT_DATA`, renders `UnverifiedNote` ("Not enough price history yet") instead of an empty chart. |
| `SellerTable`                                  | `listing[]`                       | Sort by price or total; condition/seller-type chips; `ListingFlag` badges; affiliate disclosure; all "Visit" links route to `/v1/out/:id` (`rel="noopener noreferrer sponsored"` when `isAffiliate`). |
| `ListingFlag`                                  | `ListingFlag + FlagSeverity`      | Icon, short label, tooltip detail. Neutral wording ("check this"), never "scam".                                                 |
| `VariantPicker`                                | `variant.options`                 | Option selectors with unavailable combinations disabled.                                                                         |
| `SpecTable`                                    | `ResolvedSpec[]`                  | Grouped by `specDefinition.group`; normalized units with original source value on hover.                                         |
| `SpecConflict`                                 | `claimed` + `measured`            | Side-by-side display (e.g., `"Manufacturer: 30 h · Independent test: 27 h"`). Never hides one.                                   |
| `ComparisonGrid`                               | Up to 3 variants                  | Sticky header, difference highlighting via `specDefinition.direction`, "why it matters for you" row.                             |
| `ClaimKindBadge`                               | `ClaimKind`                       | Six variants matching `ClaimKind` enum.                                                                                          |
| `EvidenceChip`                                 | `evidence`                        | Source name, type, URL, `observedAt`; opens popover/drawer with extracted claim.                                                 |
| `SourceList`                                   | `evidence[]`                      | Compiled "Sources" section for product pages and reports.                                                                        |
| `UnverifiedNote`                               | —                                 | Standard `"Information not verified"` fallback state.                                                                            |
| `ReviewThemeBar`                               | `themeStats`                      | Positive/mixed/negative split per theme with analyzed review count.                                                              |
| `IssueCard`                                    | `issueCluster`                    | Title, count, prevalence %, `ConfidenceLevel`, max 5 snippets + links. `LOW` confidence renders `"Isolated reports"`.            |
| `ProsConcerns`                                 | `productInsight.summary`          | Bullet list where each item carries `EvidenceChip`s.                                                                             |
| `AlternativeCard`                              | `productRelationship`             | `PricePosition` badge, price delta, similarities, differences, trade-offs, and `Not interested` / `More like this` feedback buttons (`POST /v1/research/:id/feedback`). |
| `ConditionAlternativesList`                    | `listing[]` (`OPEN_BOX \| REFURBISHED \| USED`) | Lists all open-box, refurbished, and second-hand offers as alternatives with condition badge, savings vs. `NEW`, warranty/return notes, `USED_OR_REFURBISHED` flag, and `/v1/out/:id` link. |
| `FitCard`                                      | `researchReport.fit[]`            | Passed requirements (✓) and trade-offs (✗) with `EvidenceChip`s.                                                                 |
| `VerdictBanner`                                | `ReportVerdict`                   | Five verdict states (`BUY_NOW`, `WAIT`, `DEPENDS` with `condition`, `CONSIDER_ALTERNATIVES`, `INSUFFICIENT_DATA`), always paired with trade-offs. |
| `NoticeBar`                                    | `NoticeCode[]`                    | Renders deterministic code-generated warnings (`PRICES_UNDATED`, `NO_LOCAL_LISTINGS`, `HARD_CONSTRAINT_UNVERIFIED`, `PRICE_RISE`, `STALE_DATA`, `SOURCE_SKIPPED`, `LISTING_NEEDS_REVIEW`, `THIN_EVIDENCE`, `VARIANT_UNCLEAR`, `SOURCE_PARTIAL`, `OUT_OF_SCOPE`, `CANNOT_PREDICT`, `CANNOT_VERIFY`). |
| `PriceTokenText`                               | Claim text + verified DB records  | Parses typed tokens (`{{money:...}}`, `{{count:...}}`, `{{spec:...}}`) inside claims and renders `Money`, `FreshnessStamp`, and verified values inline. |
| `NeedsCheckList`                               | Unverified hard constraints       | Checklist of unverified constraints or seller details the buyer should confirm before purchasing.                                 |
| `ResearchProgress` & `ResearchClarificationCard` | `researchSession.stages` / `clarifications` | Collapsible `<Trace>` / `<TraceCollapsible>` stage checklist (`PENDING`, `RUNNING`, `DONE`, `SKIPPED`, `FAILED`) polling `GET /v1/research/:id` every 2s. When `status === "NEEDS_CLARIFICATION"`, `ResearchClarificationCard` renders `@workspace/ui/components/questionnaire` in the bottom composer slot with `Skip questions`. |
| `ReportView`                                   | `researchReport.blocks` / `sections` | Renders typed `blocks` (`schemaVersion: 2`) or legacy `sections` (`schemaVersion: 1`) with `NoticeBar`, `PriceTokenText`, `MarkdownContent` (`react-markdown` + `remark-gfm`), inline `ClaimKindBadge` / `EvidenceChip` / `UnverifiedNote` claims, collapsible `<TraceCollapsible>` sources (`Used N sources`), and `MessageActions` (Copy / Regenerate). |
| `ResearchChat`                                 | `researchMessage[]` (role, content, evidenceIds) | Follow-up Q&A turns rendered as `<MessageScrollerItem>`s inside the shared full-height `MessageScroller` on `/research/[id]`. `USER` turns right-aligned in `<Bubble variant="muted" align="end">`; `ASSISTANT` turns left-aligned with `MarkdownContent`, inline `EvidenceChip`s, and `MessageActions`. |
| `ResearchComposer`                             | `CreateResearchDto` / `CreateResearchMessageDto` | Shared composer on `/`, `/research`, and `/research/[id]` built with `InputGroup` (`InputGroupTextarea`, `InputGroupAddon`, `InputGroupButton`), `Popover` + `PopoverTrigger` (`nativeButton={false}`) + `Command` for cursor-aware `@` product mentions and `/` deterministic actions (`/quick`, `/compare`, `/alternatives`, `/prices`, `/specs`, `/reviews`, `/refresh`, `/url`), `+` `DropdownMenu`, and circular submit/stop buttons. |
| `SessionSwitcher`                              | `ResearchSessionDto[]`            | `Popover` switcher in `<AppHeader>` for searching, switching, creating, and deleting research sessions (with `AlertDialog` confirmation). |
| `AlertForm`                                    | `priceAlert`                      | Type, basis, target/percent, sellers, conditions, mode, cooldown (Phase 2).                                                      |
| `PreferenceForm`                               | `userPreference`                  | Importance levels, premium preference, preferred/avoided brands (Phase 2).                                                       |
| `AffiliateDisclosure`                          | `source.affiliate.disclosureText` | Inline + page-level disclosure.                                                                                                  |
| `EmptyState`, `ErrorState`, `RateLimitedState` | —                                 | Clear recovery action or retry-after time.                                                                                       |

---

## 6. Application Routes (`apps/web/app/` & `constants/app-routes.ts`)

All route paths and dynamic builders (e.g., `APP_ROUTES.product(slug)`) must be imported from `apps/web/constants/app-routes.ts`—never hardcoded in components, `proxy.ts`, or redirects.

| Route                                                       | Purpose                                                                                                              |
| :---------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------- |
| `/`                                                         | Centered AI research hero (`ResearchComposer` + `ResearchSuggestions` pills) + 4 entry links (research, compare, alternatives, find for needs). |
| `/search`                                                   | `<AppHeader>` + `<AppContent>` single-row `InputGroup` search + inline `Category`/`Brand` `<Select>` filters (mobile `Sheet`) + product cards / centered `<Empty>`. |
| `/p/[slug]`                                                 | `<AppHeader>` + `<AppContent>` product research page following §2 answer order.                                     |
| `/compare`                                                  | `<AppHeader>` + `<AppContent>` side-by-side `ComparisonGrid` (up to 3 variants).                                     |
| `/alternatives/[slug]`                                      | Alternative explorer grouped by `PricePosition` and `RelationType`.                                                  |
| `/research`                                                 | Full-height workspace (`<AppHeader>` with `SessionSwitcher`, centered `<Empty>` + `ResearchSuggestions`, pinned bottom `ResearchComposer`). |
| `/research/[id]`                                            | Full-height chat workspace (`<AppHeader>` with `SessionSwitcher` + Share/New, `<MessageScroller>` with `ResearchProgress` → `ReportView` → `ResearchChat`, pinned `ResearchClarificationCard` or `ResearchComposer`). |
| `/research/share/[token]`                                   | Public read-only shared `ReportView` (`GET /v1/research/share/:token`).                                              |
| `/watchlist`                                                | Saved/tracked products, active alerts, recent price changes (Phase 2).                                               |
| `/settings/[path]`                                          | Better Auth UI settings (`/settings/account`, `/settings/security`, etc.); `/settings/preferences` and `/settings/notifications` for preferences and notification inbox (Phase 2). |
| `/auth/[path]`                                              | Better Auth UI forms (`/auth/sign-in`, `/auth/sign-up`, `/auth/forgot-password`, `/auth/reset-password`, etc.). After sign-in or sign-up, redirect to `redirectTo` or the last active research session (`/research/[id]`) if one exists; otherwise redirect to `/`. |
| `/admin/...`                                                | Match review queue, catalog CRUD, sources, ingestion runs, audit log, metrics, storage (`EDITOR`/`ADMIN`).           |

---

## 7. Accessibility & State Rules

- Full keyboard navigation and visible focus rings on all interactive elements.
- Charts must include a data-table alternative or text summary (e.g., `"Lowest in 90 days: ৳..."`).
- Respect `prefers-reduced-motion`.
- Verify WCAG contrast for all status/evidence tokens in both light and `.dark` themes.
- Every list and chart must implement loading (`Skeleton`), empty, error, and stale states.
- **Unsupported category empty state:** When a search returns no results because the category is not yet supported, render `EmptyState` with copy: "We're focusing on Smartphones, Laptops, and Audio for now. More categories coming soon." Never show a blank page or generic "no results".
- **Comparison basket:** Comparison state is managed entirely via URL query params (`/compare?variantIds=a,b,c`). Maximum 3 variants. Each product page (`/p/[slug]`) shows an "Add to Compare" button that appends `variantId` to the URL. The `VariantPicker` on the compare page allows swapping a slot. No localStorage or sessionStorage used for comparison state.

---

## 8. SEO & Crawling

- **Sitemap:** Generate a dynamic `sitemap.xml` at `/sitemap.xml` listing all `ACTIVE` products (`/p/[slug]`), categories (`/search?category=...`), and alternatives pages (`/alternatives/[slug]`). Exclude `/admin/*`, `/api/*`, `/internal/*`, `/research/*`, `/account/*`, `/watchlist`.
- **`robots.txt`:** Allow all public product and search pages; disallow `/admin/`, `/api/`, `/internal/`, `/research/`, `/account/`, `/watchlist/`.
- **Canonical tags:** Every product page sets `<link rel="canonical" href="/p/[canonical-slug]" />`. When `GET /v1/products/:idOrSlug` returns `{ redirectTo }` (merged product), the page performs a `301` redirect server-side to the new slug before rendering.
- **Structured data:** Product pages include JSON-LD `Product` schema with name, brand, description, image, and offers (from `listing[]`) where `listing.isAffiliate` disclosures are reflected.
