# BuyWise — Phased Implementation Plan (`PLAN.md`)

This roadmap defines the step-by-step milestones to build BuyWise. Mark tasks `[x]` as each atomic unit of work is complete.

> **Phase mapping to PRD §6 release scope:** Phases 0–4 together constitute the **MVP**. Phase 5 is **PRD Phase 2** (Alerts, Watchlist, Preferences). Phase 6 is **PRD Phase 3 / Hardening** (future: `WEB_PUSH`, browser extension, image search, etc.). The word "Phase" in this file refers to implementation order, not PRD release tiers.

---

## Phase 0: Monorepo Foundation & Auth Setup

- [x] Initialize Turborepo with `pnpm` workspaces (`apps/web`, `apps/api`, `packages/dtos`, `packages/ui`, `packages/typescript-config`).
- [x] Configure `packages/dtos` (`@buywise/dtos`) with compiled-package explicit `"exports"` (`./src/*.ts` types / `./dist/*.js` default), `turbo.json` `^build -> typecheck`, root primitives (`primitives.ts`, `error-codes.ts`, `money.dto.ts`, `pagination.dto.ts` with `CursorPaginationQuerySchema`, `enums.ts`), and domain subpath exports (`<subpath>/`, with `@buywise/dtos/sources` mapped to `modules/ingestion`), Zod schemas, and `z.infer` DTO types.
- [x] Scaffold `apps/api` with NestJS 12 clean 4-layer modular monolith (`controller → application/ → pure domain/ + module-private repositories/`, `infra/`, `system/`, isolated `SeedModule`).
- [x] Configure `AppModule` + `infra/` (`ConfigModule.forRoot` Zod validation + `MongooseModule.forRootAsync` sharing one `MongoClient` pool with Better Auth `AUTH_INSTANCE`; `infra/rate-limit/`, `infra/auth/`, `TransactionService` opaque `TransactionContext`, `AppDomainError`/`AppErrorKind`, `requestIdMiddleware` `x-request-id`, `StandardSchemaValidationPipe`, `HttpExceptionFilter` via `APP_*` + `useExisting`, shared `configureApp()`, `ConsoleLogger({ json, redact })`, `enableShutdownHooks()`).
- [x] Configure CORS in `main.ts` / `configureApp()`: `app.enableCors({ origin, credentials: true })`.
- [x] **Better Auth Native Mount:** Follow ARCHITECTURE.md §3 — mount `toNodeHandler(auth)` from `better-auth/node` on the raw Express instance in `main.ts` (`bodyParser: false` + re-enable `express.json()` after), `@Session()`, `@Public()`, `@OptionalAuth()`, `@Roles()` in `infra/auth/`, `admin` + `anonymous` plugins.
- [x] Configure dev-mode email verification logger (logs verification/reset links to console; Brevo/Resend in production).
- [x] Scaffold `apps/web` with Next.js 16 App Router, React 19, Tailwind CSS v4, wired to `@workspace/ui` (`packages/ui`, shadcn/ui `base-nova` / Base UI, `@workspace/ui/globals.css`).
- [x] Apply BuyWise domain design tokens (`--kind-*`, `--price-*`, `--fresh`, `--aging`, `--stale`) in `packages/ui/src/styles/globals.css` (and apply shadcn theme generator preset when ready via `pnpm dlx shadcn@latest apply <code> --only theme,font` in `packages/ui`).
- [x] Define `apps/web/constants/api-routes.ts` and `apps/web/constants/app-routes.ts` as single sources of truth for all API and frontend routes.
- [x] Set up `lib/api-server.ts` (`server-only`), `lib/api-client.ts`, `lib/query-client.ts` + TanStack Query v5 (`features/<module>/lib/api.ts`, `features/<module>/hooks/{queries.ts,mutations.ts}`, `features/<module>/utils/`) in `apps/web`.
- [x] Add Next.js security headers in `next.config.ts` (CSP, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`).

---

## Phase 1: Core Catalog, Ingestion & Seed Fixtures

- [x] Define MongoDB schemas: `brand`, `category`, `product`, `productVariant`, `specDefinition`, `productIdentifier`.
- [x] Create `adminAuditLog` schema and service (needed for Phase 1 catalog merges by editors).
- [x] Implement `catalog` module (CRUD endpoints, variant relations, category hierarchies, product merge with audit log).
- [x] Create reproducible JSON seed fixtures in `apps/api/src/seed/`:
  - [x] **Smartphones**
  - [x] **Laptops**
  - [x] **TWS & Headphones (Audio)**
- [x] Complete `SafeFetcher` in `apps/api/src/infra/safe-fetcher.service.ts`:
  - [x] Host domain allowlist check (`allowedHosts`), protocol guard, SSRF private/loopback IP blocking, response-size cap (2 MB), and `AbortController` timeout.
  - [x] `robots.txt` compliance check against `source.policy.respectsRobotsTxt`.
  - [x] Per-domain rate-limiting (`source.policy.rateLimitPerMinute`).
- [x] Implement `ingestion` pipeline & `matching` module:
  - [x] `SearchPort` + normalized search domain errors (`modules/ingestion/search/`).
  - [x] `TavilySearchProvider` (via `SafeFetcher` + Zod boundary validation) and `SEARCH_PROVIDER` exhaustive factory wired in `IngestionModule`.
  - [x] Raw snapshot hashing (no raw HTML stored; `contentHash` only).
  - [x] Schema.org `Product` JSON-LD parser for user-pasted URLs (`parseJsonLdProductPage`).
  - [x] Zod schema normalization (currencies → minor units, units, option sets).
  - [x] Deduplication by `dedupeKey` / `contentHash` & Mongo lease-based `job` queue (`POST /internal/jobs/tick`, `/health`, `/ready`).
  - [x] Entity matching & URL ingestion (`matching` module: `EntityMatchingService`, `IngestUrlUseCase` with single-transaction atomic listing + price + batch evidence, `ResolveProductUseCase`, `RefreshProductUseCase`, `POST /v1/products/resolve`, `POST /v1/products/:id/refresh`).

---

## Phase 2: Evidence System & Prices

- [x] Implement `evidence` collection and service (spec resolution, `claimed` vs `measured` conflict rules, `dedupeKey` upsert).
- [x] Implement `listings` module (`seller` & `listing` schemas/repos, `listingKey` index, affiliate `/v1/out/:listingId` redirect, admin moderation queue, Condition Alternatives) & `ListingFlag` detection in `prices` analytics.
- [x] Implement `prices` module:
  - [x] `priceObservation`: standard collection, 12-month TTL index on `observedAt`, write-on-change only.
  - [x] `daily` job: `priceDaily` rollup (one variant at a time; skip outliers).
  - [x] `variantPriceSummary` recompute: `PriceStatus` gated to ≥14 days / ≥2 offers.
  - [x] Price history endpoint with gap handling.
- [x] Implement `source` and `ingestionRun` modules.

---

## Phase 3: AI Prompts & Hallucination Protection (Evidence Gate)

- [x] Implement `ai` module:
  - [x] `LlmPort` Symbol-token interface (`LLM_PRIMARY_PORT`, `LLM_FALLBACK_PORT`), Gemini primary, Groq/OpenRouter fallback.
  - [x] Exponential backoff, `Retry-After` (`retryAfterMs`), structured bypass telemetry, markdown fence stripping, and `EmbeddingUnavailableError` (no cross-provider embedding fallback).
  - [x] Per-user daily research quota enforcement (config: 20/day registered, 5/hr guest).
- [x] Implement structured prompt pipelines:
  - [x] `query-parser.prompt.ts`: Extracts category, constraints, budget.
  - [x] `review-analyzer.prompt.ts`: Cluster pros, cons, issue frequencies.
  - [x] `alternative-engine.prompt.ts`: Compares alternatives and price positions.
  - [x] `research-synthesizer.prompt.ts`: Generates structured buying report.
- [x] **Evidence Gate (`evidence-gate.rules.ts`):**
  - [x] Validate all claims cite existing `evidenceId`s.
  - [x] Enforce `support: UNVERIFIED` on unsourced assertions.
  - [x] Code-level injection of numbers (prices, specs, counts) — never from LLM prose.
- [x] Implement `research` module with multi-stage session tracking and conversational follow-up.
- [x] Implement `Idempotency-Key` dedup for `POST /v1/research` _(Phase 5 repeats for `POST /v1/me/alerts` & `POST /v1/me/saved`)_:
  - [x] Store `idempotencyKey` on `researchSession` (compound `(userId, idempotencyKey)` unique partial index + 24h replay window; repeat pattern for `alerts`/`saved` in Phase 5).
  - [x] On duplicate key error (11000), return the original response.
- [x] Implement `Idempotency-Key` dedup for `POST /v1/me/alerts` and `POST /v1/me/saved` (Phase 5).

---

## Phase 4: Frontend Application (`apps/web`)

- [x] Configure `proxy.ts`, `lib/api-server.ts`, and `lib/api-client.ts` to communicate with `apps/api` (`API_URL` / `/api/*` and `/v1/*` rewrites).
- [x] Build UI components in `apps/web/components/` and `apps/web/features/`:
  - [x] `<Money />`, `<FreshnessStamp />`, `<PriceStatusBadge />`, `<PriceBlock />`.
  - [x] `<SpecConflict />`, `<ClaimKindBadge />`, `<EvidenceChip />`, `<UnverifiedNote />`.
  - [x] `<PriceHistoryChart />` (Recharts, range switcher, gap handling).
  - [x] `<SellerTable />` with `<ListingFlag />` badges and affiliate disclosure.
  - [x] `<ResearchProgress />` polling `GET /v1/research/:id` every 2 s.
  - [x] `<ResearchComposer />` with leading `@` product/variant mentions and `/` slash actions.
  - [x] `<ReportView />`, `<VerdictBanner />`, `<FitCard />`.
  - [x] `<AlternativeCard />`, `<IssueCard />`, `<ReviewThemeBar />`.
- [x] Build Search & Query input view (natural language + category filtering).
- [x] Build Product Research Report page (answer order per DESIGN.md §2).
- [x] Build Comparison grid (`/compare`, up to 3 variants).
- [x] Build Conversational follow-up chat panel for active research sessions.

---

## Phase 5: Phase 2 Features (Alerts, Watchlist, Preferences)

- [x] Implement `me` module (`userPreference`, `savedProduct`): `GET`/`PUT /v1/me/preferences`, `GET`/`POST`/`PATCH`/`DELETE /v1/me/saved`.
- [x] Implement `alerts` module (`priceAlert`, `notification`):
  - [x] Alert creation with `ruleKey` dedup (unique index partial `{status:"ACTIVE"}`).
  - [x] Alert evaluation on each `tick` job: intersect `priceAlert.channels` with `userPreference.notifications`.
  - [x] `EMAIL` delivery via Brevo (create Brevo templates for price alert, back-in-stock, research complete, system).
  - [x] `IN_APP` delivery: write `notification` row; mark read via `POST /v1/me/notifications/:id/read`.
  - [x] `WEB_PUSH` gated to Phase 6 (requires `pushSubscription` collection + VAPID keys).
  - [x] Email bounce handling: set `DELIVERY_FAILING` on alert after repeated failures.
- [x] Build Phase 2 UI: Watchlist page (`/watchlist`), Alert form, Preferences page (`/settings/preferences`), Notification inbox (`/settings/notifications`).

---

## Phase 6: Hardening, Testing & Launch

- [x] End-to-end integration tests: ingestion → evidence → research report.
- [x] Stress-test Gemini 429 rate limiting with mocked responses.
- [x] Mobile viewport audit (44px tap targets, bottom `Sheet` for filters, reduced-motion support).
- [x] Privacy audit: confirm PII is never sent to LLM; confirm no reviewer names or profile IDs are stored.
- [x] Atlas M0 storage guard: `daily` job halts ingestion at 400 MB; `GET /v1/admin/storage` verified.
- [x] Verify `x-internal-secret` guard on all `/internal/jobs/*` routes.
- [x] Configure static Vercel schedules for protected `tick` and `daily` internal job routes with MongoDB leases, retry/backoff recovery, privacy-safe run observability, and 15-minute/03:00 UTC cadence.
- [x] Add a deterministic Vitest AI quality evaluation suite with golden fixtures, evidence/matching/provider/review checks, privacy-safe JSON reporting, blocking thresholds, and opt-in live smoke support. The current suite passes 20 evaluation tests; fixture metrics remain separate from real-world accuracy.
- [x] Verify CORS config with `WEB_ORIGIN` for Vercel → Cloud Run deploy.
- [x] Security headers audit: CSP, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy` in `next.config.ts`.
- [x] Production build verification: `pnpm build` across all packages with zero errors.
- [ ] Move `apps/web` to Vercel Pro / Netlify before enabling affiliate links or paid tiers.

---

## Phase 7: Typed Answer Blocks, Notices & Quick Research

- [x] **DTOs & Schemas (`packages/dtos` + `apps/api`):**
  - [x] Add `QUICK` to `ResearchModeSchema`, `NoticeCodeSchema`, `FeedbackActionSchema`, and `ResearchFeedbackSchema`.
  - [x] Add `capturedAtKnown?: boolean` to `ListingCurrentPriceSchema` and Mongoose `listing` schema/mapper.
  - [x] Add `feedback` array to `researchSession` and `blocks` + `notices` (`schemaVersion: 2`) to `ResearchReportSchema` / Mongoose `researchReport` schema.
- [x] **AI Pipeline, Evidence Gate & Endpoints (`apps/api`):**
  - [x] Upgrade `injectVerifiedNumbers` in `evidence-gate.rules.ts` to support typed value tokens (`{{money:...}}`, `{{count:...}}`, `{{spec:...}}`) from verified database values.
  - [x] Emit deterministic `NoticeCode`s (`PRICES_UNDATED`, `NO_LOCAL_LISTINGS`, `HARD_CONSTRAINT_UNVERIFIED`, etc.) in `ResearchOrchestratorService`.
  - [x] Add language-matching instructions (`English`, `Bangla`, `Banglish`) to `query-parser` and `research-synthesizer` prompts.
  - [x] Support `QUICK` mode synchronous `200` fast-path on `POST /v1/research` when fresh cached data satisfies the query.
  - [x] Add `POST /v1/research/:id/feedback` (`NOT_INTERESTED` | `MORE_LIKE_THIS`) to steer candidate ranking/alternatives.
- [x] **Frontend UI (`apps/web`):**
  - [x] Build `NoticeBar`, `PriceTokenText`, and `NeedsCheckList` components; update `FreshnessStamp` to show `unknown` when `capturedAtKnown === false`.
  - [x] Update `ReportView` to render typed `blocks` (`schemaVersion: 2`) with `sections` fallback (`schemaVersion: 1`).
  - [x] Wire `Not interested` / `More like this` feedback buttons on candidate/alternative cards and `/quick` mode in `ResearchComposer`.
  - [x] Add unit/integration tests and verify `pnpm build && pnpm typecheck && pnpm lint && pnpm test`.
