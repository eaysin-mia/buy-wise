# Design

## Context

Phase 3 completed the backend `/v1/research/*`, catalog, listings, prices, and evidence APIs, while `apps/web` currently provides Next.js 16.4.6 App Router scaffolding (`proxy.ts`, `next.config.ts` rewrites, `lib/api-client.ts`, `lib/api-server.ts`, `constants/api-routes.ts`, `constants/app-routes.ts`, Better Auth UI `/auth/*` & `/settings/*`, and `(marketing)/page.tsx`) plus an outdated `features/research/` stub referencing `ResearchSynthesizerOutputSchema` and `FollowUpOutputSchema`.

This design delivers Phase 4 (`apps/web` + `packages/ui` domain tokens) while strictly enforcing `AGENTS.md` §5, `docs/DESIGN.md`, and `shadcn` (`base-nova`) composition rules.

## Goals / Non-Goals

**Goals:**
- Keep `packages/ui` a pure leaf package (`globals.css` semantic domain tokens + Base UI primitives with `render` triggers, never `asChild`, zero imports of `@buywise/dtos`, `next/*`, or `apps/*`).
- Align `apps/web/features/research/` with `@buywise/dtos/research` and create clean vertical feature slices for `catalog`, `listings`, `prices`, and `evidence` (`lib/api.ts` Zod-validated fetchers + TanStack Query v5 `queryOptions()` & `*Keys` factories without manual `useQuery<T>` generics).
- Compose existing `@workspace/ui` primitives (`StatusState`, `Empty`, `Alert`, `InputGroup`, `ToggleGroup`, `FieldGroup`/`Field`, `DescriptionList`, `StatCard`, `DataTable`, `Chart`, `MessageScroller`, `Message`, `Bubble`, `Marker`, `Trace`) for all domain components.
- Implement `/`, `/search`, `/p/[slug]`, `/compare`, `/research`, `/research/[id]`, `/research/share/[token]`, `/sitemap.xml`, and `/robots.txt` as RSC-first pages with minimal `"use client"` leaves, strictly using `APP_ROUTES` and `API_ROUTES`.

**Non-Goals:**
- Phase 5 features (`me` preferences/watchlist, `alerts` price alerts, `notifications`, `/watchlist`, `/settings/preferences`, `/settings/notifications`, `/deep`, `/save`, `/alert`, `/tco` slash commands).
- Phase 2 deferred backend review/community/insight endpoints (`reviews`, `community`, `insights` modules); UI renders `ReportView` sections (`CUSTOMER_FEEDBACK`, `RECURRING_ISSUES`, `ALTERNATIVES`, `USER_ANALYSIS`, etc.) and `UnverifiedNote` cleanly from existing Phase 3 endpoints.

## Decisions

### 1. Vertical Feature Slices & TanStack Query v5 Data Layer (`apps/web/features/`)
- **`features/research/`**: Update `lib/api.ts` to cover `startResearch` (`CreateResearchResponseSchema`), `clarifyResearch`, `listResearchHistory` (`PaginatedResearchSessionsSchema`), `getResearchSession` (`ResearchSessionSchema`), `cancelResearchSession`, `regenerateResearch`, `deleteResearchSession`, `getResearchReport` (`ResearchReportSchema`), `getSharedResearchReport`, `shareResearchSession`, `unshareResearchSession`, `listResearchMessages` (`PaginatedResearchMessagesSchema`), and `askResearchFollowUp` (`PostResearchMessageResponseSchema`). Poll `GET /v1/research/:id` every `2000ms` via `refetchInterval` in `useResearchSession()` while `status === 'QUEUED' || status === 'RUNNING'`.
- **`features/catalog/`**, **`features/listings/`**, **`features/prices/`**, **`features/evidence/`**: Add pure `lib/api.ts` fetchers (supporting both `apiClient` and `apiServer` for SSR/metadata pages like `/p/[slug]`) and `hooks/queries.ts` (`queryOptions()` + `*Keys`) / `hooks/mutations.ts` (`refreshProduct`).

### 2. Semantic Domain Tokens (`packages/ui/src/styles/globals.css`)
- Reuse existing `--success`, `--warning`, `--info`, and `--destructive` variables already defined in `packages/ui/src/styles/globals.css`, and add only the missing BuyWise tokens (`--kind-{source-claim,measured,user-opinion,community,system,ai}`, `--price-{historical-low,near-low,typical,above,unknown}`, `--fresh`, `--aging`, `--stale`, and `-subtle` tints) in `:root`, `.dark`, and `@theme inline`. All status/evidence components pair color with a `lucide-react` icon and text label.

### 3. UI Composition, `base-nova` & React 19 Patterns
- **Base UI (`base-nova`) & `shadcn` rules:** Use `render` prop for custom triggers (never `asChild`), keep `*Item` inside `*Group` (`CommandGroup`, `SelectGroup`, `DropdownMenuGroup`), include `DialogTitle`/`SheetTitle` (with `sr-only` if hidden), use `flex`/`flex-col` + `gap-*` (never `space-x-*`/`space-y-*`), `size-*` for equal dimensions, `truncate`, `cn()`, no manual `dark:` overrides or manual `z-index` on overlays, `Spinner` + `data-icon` + `disabled` on pending buttons, and Base UI `Toast` (`@workspace/ui/components/toast`) for notifications.
- **Composing existing `@workspace/ui` primitives:**
  - `EmptyState`, `ErrorState`, and `RateLimitedState` wrap `@workspace/ui/components/status-state` (`StatusState`) and `Empty`.
  - `PriceHistoryChart` uses `@workspace/ui/components/chart` (`ChartContainer`, `ChartTooltip`), Recharts `LineChart`, `ToggleGroup` + `ToggleGroupItem` for `30d`/`90d`/`365d`/`all`, `connectNulls={false}` gap handling, an accessible summary/table fallback, and `UnverifiedNote` on `INSUFFICIENT_DATA`.
  - `SellerTable` uses `@tanstack/react-table` + `@workspace/ui/components/table` / `DataTable`, sorting by price or total, `ListingFlag` badges, `AffiliateDisclosure`, and `/v1/out/:listingId` links (`rel="noopener noreferrer sponsored"` when `isAffiliate === true`).
  - `ResearchComposer` composes `InputGroup` + `InputGroupTextarea` + `InputGroupAddon` + `Popover` + `Command`/`CommandGroup` + mobile `Sheet` (`44px` minimum tap targets), `@` product autocomplete querying `GET /v1/search`, and deterministic `/` slash routing (`/compare`, `/alternatives`, `/prices`, `/specs`, `/reviews`, `/refresh`, `/url`).
  - `ResearchProgress` composes `Trace`/`TraceLine`/`TraceIcon` for stage progress and `FieldGroup`/`Field` for `NEEDS_CLARIFICATION` answers.
  - `ResearchChat` composes `MessageScroller`, `Message`, `Bubble`, `Marker`, and `Trace` (`TraceLine`/`TraceCollapsible`) with inline `EvidenceChip`s, `ClaimKindBadge`, `Skeleton`, and `RateLimitedState` on `429`.
- **RSC-first & Modern Web Guidance:** Keep App Router pages (`/search`, `/p/[slug]`, `/compare`, `/research`, `/research/share/[token]`) as Server Components, isolate `"use client"` strictly to interactive leaves, derive state during render (no synchronous `setState` in `useEffect`), and consult `modern-web-guidance` before implementing responsive tables, dialogs/sheets, tabs, and `prefers-reduced-motion` behaviors.

### 4. App Router Pages & SEO (`apps/web/app/`)
- **`/` (`(marketing)/page.tsx`)**: Hero `"What are you looking to buy?"` with `ResearchComposer` + 4 entry cards linking via `APP_ROUTES`.
- **`/search`**: Server/client query & category filtering, mobile `Sheet` filters (`FieldGroup`), and unsupported-category `EmptyState` (`"We're focusing on Smartphones, Laptops, and Audio for now. More categories coming soon."`).
- **`/p/[slug]`**: Server Component calling `GET /v1/products/:idOrSlug`; triggers `permanentRedirect(APP_ROUTES.PRODUCT(res.redirectTo))` on merged products; renders canonical link, JSON-LD `Product` structured data, and sections in `DESIGN.md` §2 answer order (`VariantPicker`, `PriceBlock`, `SellerTable`, `ProsConcerns`/`Evidence`, `SpecTable`/`SpecConflict`, `PriceHistoryChart`, `SourceList`, plus `"Add to Compare"` link to `/compare`).
- **`/compare`**: Reads `?variantIds=a,b,c` (max 3), renders `ComparisonGrid` with sticky header, `specDefinition.direction` difference highlighting, and slot swapping via `VariantPicker`.
- **`/research`, `/research/[id]`, `/research/share/[token]`**: Session history list, live `ResearchProgress` -> `NEEDS_CLARIFICATION` form -> `ReportView` + `VerdictBanner` + `FitCard` + share/regenerate/cancel + `ResearchChat`, and public read-only shared report view.
- **`sitemap.ts` & `robots.ts`**: Keep `/admin/`, `/api/`, `/internal/`, `/research/`, `/settings/`, `/watchlist/` disallowed in `robots.txt` and populate `sitemap.xml` with active catalog products and categories.

## Risks / Trade-offs

- **Backend `apps/api` availability during Next.js build (`sitemap.ts`)**: `sitemap.ts` must gracefully return base routes if `API_URL` is unreachable during offline `next build` so CI/local builds never fail when MongoDB/API isn't running.
- **Large component surface**: Keeping domain components focused and co-locating feature-specific UI inside `features/{research,catalog,listings,prices,evidence}/components/` while keeping shared primitives in `apps/web/components/` prevents cross-feature tangles.
