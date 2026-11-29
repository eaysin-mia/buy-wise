# BuyWise — Design System & UI Specification (`docs/DESIGN.md`)

Single source of truth for UI tokens, components (`apps/web/src/components/`, `apps/web/src/features/`), page routes (`apps/web/src/app/`), and accessibility rules.

---

## 1. Stack & Structure

| Layer          | Choice                                 | Notes                                                                                                      |
| :------------- | :------------------------------------- | :--------------------------------------------------------------------------------------------------------- |
| **Styling**    | Tailwind CSS v4 (`4.3.x`)              | CSS-first `@theme` config in `apps/web`; no `tailwind.config.js`.                                          |
| **Components** | shadcn/ui (`apps/web/src/components/`) | Installed directly into `apps/web`; feature-specific UI lives in `apps/web/src/features/<module>/`.        |
| **Primitives** | Base UI or Radix UI                    | Pick one via `shadcn init`; `style`, `iconLibrary`, and `baseColor` defined in `apps/web/components.json`. |
| **Icons**      | `lucide-react`                         | `iconLibrary: "lucide"`.                                                                                   |
| **Charts**     | Recharts (via shadcn chart)            | Used for `PriceHistoryChart`.                                                                              |
| **Forms**      | `react-hook-form` + Zod                | Reuse schemas from `@buywise/dtos`.                                                                        |
| **Tables**     | TanStack Table                         | Used for comparison, seller listings, and admin views.                                                     |
| **Dark Mode**  | `.dark` class + CSS variables          | `cssVariables: true` in `components.json`.                                                                 |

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

## 3. Design Tokens

Defined once in `apps/web/src/app/globals.css` as Tailwind v4 `@theme` variables (light + `.dark`). Use semantic tokens only—never raw colors in components.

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

## 5. Component Inventory (`apps/web/src/components/` & `features/`)

### Base shadcn/ui Primitives

`Button`, `Input`, `Textarea`, `Select`, `Checkbox`, `Switch`, `Slider`, `Tabs`, `Accordion`, `Card`, `Badge`, `Dialog`, `Sheet`, `Popover`, `Tooltip`, `DropdownMenu`, `Table`, `Skeleton`, `Progress`, `Alert`, `Sonner`, `Pagination`, `Breadcrumb`, `Command`.

### Domain Components

Each maps directly to DTO types in `@buywise/dtos`:

| Component                                      | Contract / Data                   | Behavior                                                                                                                         |
| :--------------------------------------------- | :-------------------------------- | :------------------------------------------------------------------------------------------------------------------------------- |
| `Money`                                        | `{ amountMinor, currency }`       | Locale-formatted price; optional "total with shipping" variant.                                                                  |
| `FreshnessStamp`                               | `lastCheckedAt`                   | Relative age; color shifts across fresh/aging/stale thresholds; warns when stale.                                                |
| `PriceStatusBadge`                             | `PriceStatus`                     | `AT_HISTORICAL_LOW`, `NEAR_LOW`, `TYPICAL`, `ABOVE_TYPICAL`; `INSUFFICIENT_DATA` → `"Not enough history yet"`.                   |
| `PriceBlock`                                   | `variantPriceSummary`             | Lowest price, seller, 7d/30d/90d change %, `PriceStatusBadge`, `FreshnessStamp`.                                                 |
| `PriceHistoryChart`                            | `priceDaily[]`                    | Recharts line chart, range switcher (`30d`, `90d`, `365d`, `all`), handles data gaps, hover shows seller & date.                 |
| `SellerTable`                                  | `listing[]`                       | Sort by price or total; condition/seller-type chips; `ListingFlag` badges; affiliate disclosure; "Visit" links to `/v1/out/:id`. |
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
| `AlternativeCard`                              | `productRelationship`             | `PricePosition` badge, price delta, similarities, differences, trade-offs.                                                       |
| `FitCard`                                      | `researchReport.fit[]`            | Passed requirements (✓) and trade-offs (✗) with `EvidenceChip`s.                                                                 |
| `VerdictBanner`                                | `ReportVerdict`                   | Four verdict states, always paired with trade-off list.                                                                          |
| `ResearchProgress`                             | `researchSession.stages`          | Stage checklist (`PENDING`, `RUNNING`, `DONE`, `SKIPPED`, `FAILED`); polls `GET /v1/research/:id` every 2s.                      |
| `ReportView`                                   | `researchReport.sections`         | Renders sections by `ReportSectionKey`; marks claims lacking evidence as `UNVERIFIED`.                                           |
| `AlertForm`                                    | `priceAlert`                      | Type, basis, target/percent, sellers, conditions, mode, cooldown (Phase 2).                                                      |
| `PreferenceForm`                               | `userPreference`                  | Importance levels, premium preference, preferred/avoided brands (Phase 2).                                                       |
| `AffiliateDisclosure`                          | `source.affiliate.disclosureText` | Inline + page-level disclosure.                                                                                                  |
| `EmptyState`, `ErrorState`, `RateLimitedState` | —                                 | Clear recovery action or retry-after time.                                                                                       |

---

## 6. Application Routes (`apps/web/src/app/` & `constants/app-routes.ts`)

All route paths and dynamic builders (e.g., `APP_ROUTES.product(slug)`) must be imported from `apps/web/src/constants/app-routes.ts`—never hardcoded in components, `proxy.ts`, or redirects.

| Route                                                       | Purpose                                                                                                              |
| :---------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------- |
| `/`                                                         | Primary search (`"What are you looking to buy?"`) + 4 entry cards (research, compare, alternatives, find for needs). |
| `/search`                                                   | Filtered product search results; mobile filters in `Sheet`.                                                          |
| `/p/[slug]`                                                 | Product research page following §2 answer order.                                                                     |
| `/compare`                                                  | Side-by-side `ComparisonGrid` (up to 3 variants).                                                                    |
| `/alternatives/[slug]`                                      | Alternative explorer grouped by `PricePosition` and `RelationType`.                                                  |
| `/research`                                                 | User's research session history.                                                                                     |
| `/research/[id]`                                            | Live `ResearchProgress` → `ReportView` → follow-up chat panel.                                                       |
| `/watchlist`                                                | Saved/tracked products, active alerts, recent price changes (Phase 2).                                               |
| `/account`                                                  | Preferences, notification settings, active sessions, account deletion (Phase 2).                                     |
| `/account/notifications`                                    | In-app notification inbox; mark read/read-all (Phase 2).                                                             |
| `/sign-in`, `/sign-up`, `/forgot-password`, `/verify-email` | Better Auth UI forms.                                                                                                |
| `/admin/...`                                                | Match review queue, catalog CRUD, sources, ingestion runs, audit log, metrics, storage (`EDITOR`/`ADMIN`).           |

---

## 7. Accessibility & State Rules

- Full keyboard navigation and visible focus rings on all interactive elements.
- Charts must include a data-table alternative or text summary (e.g., `"Lowest in 90 days: ৳..."`).
- Respect `prefers-reduced-motion`.
- Verify WCAG contrast for all status/evidence tokens in both light and `.dark` themes.
- Every list and chart must implement loading (`Skeleton`), empty, error, and stale states.
