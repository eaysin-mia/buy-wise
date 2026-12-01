# BuyWise — System Architecture (`docs/ARCHITECTURE.md`)

Modular monolith on a zero-cost stack. See also:

- Data & indexes: [`docs/DATA_MODEL.md`](file:///home/eaysin/workspace/buy-wise/docs/DATA_MODEL.md)
- REST API surface: [`docs/API_SPEC.md`](file:///home/eaysin/workspace/buy-wise/docs/API_SPEC.md)
- Design system & UI: [`docs/DESIGN.md`](file:///home/eaysin/workspace/buy-wise/docs/DESIGN.md)
- Product requirements: [`docs/PRD.md`](file:///home/eaysin/workspace/buy-wise/docs/PRD.md)

---

## 1. Tech Stack & Versions

| Layer                             | Choice                                                                                                   | Notes                                                                                                     |
| :-------------------------------- | :------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------- |
| **Monorepo**                      | Turborepo `2.11+` + `pnpm`                                                                               | `Node.js 22.12+`                                                                                          |
| **Frontend (`apps/web`)**         | Next.js `16.4.x` (App Router), React `19`, Tailwind CSS `4.3.x`, `@workspace/ui`                         | Uses `proxy.ts` (`getSessionCookie` from `better-auth/cookies`). TanStack Query for client state/polling. |
| **Shared UI (`packages/ui`)**     | `@workspace/ui` (shadcn/ui `base-nova` / Base UI, ReUI, Better Auth UI)                                  | Shared UI primitives (`@workspace/ui/components/*`), `cn()` (`@workspace/ui/lib/utils`), and Tailwind v4 theme tokens (`@workspace/ui/globals.css`). |
| **Backend (`apps/api`)**          | NestJS `12.6.x` (ESM, Express), Mongoose                                                                 | `StandardSchemaValidationPipe` (`@nestjs/common`) with `@buywise/dtos`. Vitest + oxlint.                  |
| **Shared DTOs (`packages/dtos`)** | `@buywise/dtos` (Zod + `z.infer`)                                                                        | Root primitives (`@buywise/dtos`) + 1-to-1 domain subpaths (`@buywise/dtos/<module>`). Never `class-validator`. |
| **Database**                      | MongoDB `8.0` (Atlas Free M0) · `mongodb` driver `7.9.x`                                                 | 3-node replica set (`withTransaction()` supported). No Redis, no BullMQ.                                  |
| **Auth**                          | Better Auth `1.7.28` + `@better-auth/mongo-adapter`                                                      | Native `toNodeHandler(auth)` mount in NestJS (`admin` + `anonymous` plugins).                             |
| **AI / Search / Email**           | Gemini API (free tier primary) + OpenAI-compatible fallback, Tavily, Brevo (dev: console logger), Sentry | Provider-abstracted via `LlmPort` / `SearchPort` Port + Adapter pattern.                                  |

---

## 2. System Shape & End-to-End Request Flow

```
Browser (same-origin only: https://<web-host>/*)
  │
  ▼
Next.js 16 (apps/web)                   Vercel Hobby (pre-revenue) → Pro / Netlify / Cloud Run at launch
  │  rewrites /api/* and /v1/* → API_URL
  ▼
NestJS 12 (apps/api)                    Google Cloud Run (request-based billing, scale to zero)
  ├─ Better Auth mounted at /api/auth/*
  ├─ Modules at /v1/* (controller → domain → repositories)
  ├─ System routes at /system/* & /internal/jobs/*  ◄── Google Cloud Scheduler (3 jobs)
  └─ Providers: Gemini · Fallback LLM · Tavily · Brevo · Sentry
  │
  ▼
MongoDB Atlas Free (M0)
```

### API Communication & Auth Flows

- **Server-side (`apps/web/lib/api-server.ts`, `import "server-only"`):** Used in Server Components and Server Actions. Forwards incoming request cookies/auth headers to NestJS (`API_URL`), supports Next.js `next.tags` caching + `revalidateTag()`, and parses responses/errors against `@buywise/dtos`.
- **Client-side (`apps/web/lib/api-client.ts`):** Used via same-origin `/api/*` and `/v1/*` rewrites in `next.config.ts` (`credentials: "include"` and `Idempotency-Key` headers). Keeps session cookies first-party (`SameSite=Lax`) for Safari ITP.
- **Web API & Query Layer (`constants/api-routes.ts` → `lib/api-client.ts` → `features/<module>/lib/api.ts` → `features/<module>/hooks/{queries.ts,mutations.ts}` → JSX):**
  - `features/<module>/lib/api.ts` exports pure async functions (no React) that import Zod schemas + `z.infer` types from `@buywise/dtos/<module>` and validate API responses at runtime.
  - `features/<module>/hooks/queries.ts` defines a Query Key Factory, TanStack Query v5 `queryOptions()` (shared between Server `prefetchQuery` and Client `useQuery`), and custom `useQuery` hooks; `features/<module>/hooks/mutations.ts` defines `useMutation` hooks. Feature-local pure helpers live in `features/<module>/utils/`. Types flow automatically from `lib/api.ts` without duplicating DTOs in hooks.
- **Guest research:** First research request triggers `authClient.signIn.anonymous()`, creating a real Better Auth user with `isAnonymous = true`.
- **Client IP forwarding:** Set `advanced.ipAddress.ipAddressHeaders` / `trustedProxies` to the real proxy header (`x-real-ip` vs `x-forwarded-for` — verify on Vercel → Cloud Run deploy).
- **Affiliate redirect exception (`/v1/out/:id`):** This endpoint returns a `302` to an external seller URL. It must be proxied as a **pass-through** rewrite in `next.config.ts` (not intercepted by Next.js server rendering), so the browser follows the backend `302` directly to the external URL. Configure the rewrite with `has` or ensure it precedes any catch-all rewrite.

---

## 3. Better Auth Native Mounting

Mount Better Auth **natively** in `apps/api/src/main.ts`. Do **not** use `@thallesp/nestjs-better-auth` and do **not** use a NestJS `@Controller` for `/api/auth/*` (NestJS body parsing corrupts Better Auth's request stream for OAuth and credential flows).

**Correct pattern (`main.ts`):**

```ts
import { NestFactory } from "@nestjs/core";
import express from "express";
import { toNodeHandler } from "better-auth/node";
import { auth } from "./auth";

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { bodyParser: false });

  app.enableCors({ origin: process.env.WEB_ORIGIN, credentials: true });

  // Mount Better Auth on the raw Express 5 instance before Nest middleware
  const server = app.getHttpAdapter().getInstance();
  server.all("/api/auth/*splat", toNodeHandler(auth)); // Express 5 wildcard syntax

  // Re-enable JSON body parsing for all other NestJS routes
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  await app.listen(process.env.PORT ?? 3000);
}
```

- Implement lightweight `AuthGuard` + `@Session()`, `@Public()`, `@OptionalAuth()`, and `@Roles()` decorators in `infra/auth/` calling `auth.api.getSession({ headers: fromNodeHeaders(req.headers) })`, bypassing `cookieCache` (`disableCookieCache: true`) whenever `@Roles(...)` metadata is present so role changes/bans take effect immediately, and rejecting active `banned` accounts with `403 Forbidden`.
- Configure Better Auth (`better-auth/plugins/admin`, `better-auth/plugins/admin/access`, `better-auth/plugins/anonymous`) with explicit roles (`user`, `editor`, `admin`), `anonymous({ emailDomainName: 'anonymous.buywise.invalid' })`, `cookieCache` (`maxAge: 60s`), `rateLimit.customRules`, `emailVerification` (`sendOnSignUp`, `sendOnSignIn`, `autoSignInAfterVerification`), `useSecureCookies` in production, and derived `AppRole = UserRole` (`@buywise/dtos`) in `apps/web/features/auth/rbac.ts`.
- Webhooks in `system/` that need raw body for signature verification: use `express.raw({ type: 'application/json' })` on those specific routes, not globally.
- `apps/web` uses `createAuthClient` only; never mount Better Auth server handlers in Next.js.
- In `apps/web/proxy.ts`, check cookie existence via `getSessionCookie(request)` from `better-auth/cookies` for optimistic route gating; enforce real auth in Server Components/API.
- **Dev email:** When `NODE_ENV=development`, log verification/reset links to console; switch to Brevo/Resend in production.
- **Security headers (`next.config.ts`):** Add `Content-Security-Policy`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`.
- **Production CORS checklist (Vercel → Cloud Run):** Confirm `Set-Cookie` from Cloud Run uses `SameSite=None; Secure` (cross-site cookies). Set `trustedOrigins` in Better Auth config to the deployed Vercel web domain. Verify `credentials: "include"` is set on all `api-client.ts` calls. Test with `curl -I` from the Vercel domain after first production deploy.

---

## 4. Background Jobs (MongoDB Queue + Cloud Scheduler)

Cloud Run scales to zero, so in-process `setInterval` workers will not run reliably. Do **not** use Redis/BullMQ or uptime keep-alive pings.

Use the MongoDB `job` collection (atomic `findOneAndUpdate` leases with `lockedUntil`) triggered by **3 Google Cloud Scheduler jobs** routed to `apps/api/src/system/`:

| Job      | Schedule     | Endpoint                     | Work                                                                                                                                                                           |
| :------- | :----------- | :--------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tick`   | Every 10 min | `POST /internal/jobs/tick`   | Listing refresh, review ingestion, stalled/retry research stages, alert evaluation, notifications (30–45s budget per tick).                                                    |
| `daily`  | Daily        | `POST /internal/jobs/daily`  | `priceDaily` rollups (one variant at a time), `variantPriceSummary` recompute, `rateLimit` cleanup, 30-day anonymous-user cleanup, stuck-session reaper, 400 MB storage guard. |
| `weekly` | Weekly       | `POST /internal/jobs/weekly` | Stale review re-analysis, issue clusters, product relationship refresh.                                                                                                        |

> **Interactive research latency:** `POST /v1/research` and `POST /v1/products/resolve` must start fast-path research stages immediately (background execution within the request/worker lifecycle) rather than waiting up to 10 minutes for the next `tick` cron. `tick` acts as the retry/recovery worker if an in-flight research job stalls or times out.

---

## 5. Monorepo & Folder Structure

```text
buy-wise/
├─ apps/
│  ├─ web/
│  │  ├── app/                 # Routes, layouts, loading.tsx, error.tsx
│  │  ├── proxy.ts             # Next.js 16 optimistic auth gating (getSessionCookie)
│  │  ├── features/<module>/   # lib/api.ts (DTO-validated), hooks/{queries.ts,mutations.ts}, utils/, components/
│  │  ├── components/          # Shared domain UI & layout/ components (imports primitives from @workspace/ui)
│  │  ├── hooks/               # Common client hooks
│  │  ├── lib/                 # Infrastructure & clients: api-client.ts, api-server.ts ("server-only"), query-client.ts, auth-client.ts
│  │  ├── utils/               # Pure stateless helpers (formatting, cn, etc.)
│  │  └── constants/           # api-routes.ts (API endpoints), app-routes.ts (Next.js routes), UI limits
│  └─ api/
│     └─ src/
│        ├── modules/<module>/
│        │   ├── <module>.module.ts       # @Module wiring + NestModule.configure() if middleware needed
│        │   ├── <module>.controller.ts   # HTTP transport: guards, StandardSchemaValidationPipe, calls domain/
│        │   ├── <module>.errors.ts       # Typed domain errors & @buywise/dtos error codes
│        │   ├── <module>.middleware.ts   # Optional module-specific middleware
│        │   ├── domain/                  # Business rules, state checks, permissions, transactions
│        │   │   └── <module>.domain.ts   # Split into focused files when >200–250 lines
│        │   └── repositories/            # MongoDB persistence & DTO mapping
│        │       ├── <module>.schema.ts   # Mongoose schema, compound/TTL indexes
│        │       ├── <module>.mapper.ts   # Raw BSON / ObjectId / Date -> plain DTO (@buywise/dtos)
│        │       └── <module>.repository.ts # Queries, aggregations, atomic ops, ClientSession support
│        ├── infra/                       # Global DB connection, withTransaction(), AuthGuard,
│        │                                # RolesGuard, InternalSecretGuard, SafeFetcher, exception filter, env
│        │   ├── auth/                    # AuthGuard, RolesGuard, InternalSecretGuard, Better Auth instance
│        │   ├── database/                # TransactionService (withTransaction), cursor-pagination, mongo-errors
│        │   ├── http/                    # configureApp(), HttpExceptionFilter, parseRetryAfterMs(), stripTrackingParams()
│        │   ├── rate-limit/              # RateLimitGuard, RateLimitService (apiRateLimit TTL), RateLimitBucketSchema, @RateLimit/@SkipRateLimit
│        │   ├── env.ts                   # Zod apiEnvSchema + validateEnv() / apiEnvFromConfig()
│        │   ├── infra.module.ts          # Shared infra module — imported explicitly by feature modules (forRoot sits in AppModule)
│        │   ├── infra.errors.ts          # SafeFetchBlockedError, SafeFetchRateLimitError, RateLimitExceededError
│        │   └── safe-fetcher.service.ts  # SSRF guard: allowlist, IP/DNS private-IP block, robots.txt cache, per-domain rate limit, timeout, streaming 2 MB cap
│        ├── system/                      # HealthController (/health, shutdown-aware /ready) & InternalJobsController (/internal/jobs/tick & /daily implemented; weekly planned)
│        ├── seed/                        # Reproducible JSON fixtures (Smartphones, Laptops, TWS/Audio)
│        ├── app.module.ts
│        └── main.ts
├─ packages/
│  ├─ dtos/
│  │  └─ src/
│  │     ├── index.ts, enums.ts, error-codes.ts, money.dto.ts, pagination.dto.ts
│  │     └── <module>/                    # <module>.dto.ts, index.ts (1-to-1 with backend modules)
│  ├─ ui/                                 # @workspace/ui: shadcn/ui (base-nova/Base UI), ReUI, Better Auth UI, globals.css theme tokens
│  └─ typescript-config/                  # Shared tsconfig bases
└─ docs/
```

### Layer & Boundary Rules

- **Keep it lean:** No speculative folders, empty directories, abstract base repositories, or in-process event buses unless required.
- **`packages/dtos` (`@buywise/dtos`):** Zod schemas + `z.infer` types, enums, error codes with subpath exports (`@buywise/dtos/<module>`). **Forbidden:** Mongoose/MongoDB models, `ObjectId`, NestJS/Next.js imports, secrets, or business logic.
- **`packages/ui` (`@workspace/ui`):** Shared shadcn/ui (`base-nova` / Base UI), ReUI, Better Auth UI, and chat primitives plus Tailwind v4 CSS variables in `src/styles/globals.css`. Theme updates from shadcn theme generator (`pnpm dlx shadcn@latest apply <code> --only theme,font`) target `packages/ui`. **Forbidden:** App-specific business logic, API calls, or Mongoose/NestJS imports.
- **`apps/web`:**
  - `constants/api-routes.ts` and `constants/app-routes.ts` are the single source of truth for all backend endpoints and frontend routes—never hardcode raw path strings in `proxy.ts`, `api-server.ts`, `api-client.ts`, `<Link>`, `redirect()`, or hooks.
  - **Forbidden:** Mongoose models, direct MongoDB connections, or backend domain/transaction logic.
- **`apps/api`:**
  - `*.controller.ts`: Thin HTTP transport only; zero business rules or DB calls. Declare static routes before `:id` routes; set explicit `@HttpCode(200)` on action `POST`s, `@HttpCode(202)` on async jobs, and `@HttpCode(204)` on `DELETE`.
  - `domain/*.domain.ts`: Pure business logic, permissions, and short `withTransaction()` orchestration (never `await` LLM/HTTP/email calls inside a transaction); never import HTTP `req`/`res` or Next.js.
  - `repositories/`: Owns Mongoose schemas, atomic owner-scoped queries (`findOneAndUpdate({ _id, userId }, ...)` — never read-then-`save()`, catch Mongo `11000` instead of pre-checking uniqueness), `ClientSession` propagation, and `*.mapper.ts` so `ObjectId` and `Date` never leak outside `repositories/`.
  - **NestJS 12 ESM & DI rules:** Relative imports end in `.js`; never `import type` injected classes (only `import type` plain types like Express `Request`/`Response`); never use `Scope.REQUEST` (use `@Session()` or `AsyncLocalStorage`).
  - **Global infra & production setup:** `InfraModule` registers `AuthGuard`, `RolesGuard`, `RateLimitGuard`, and `HttpExceptionFilter` via `APP_GUARD` / `APP_FILTER` with `useExisting` (test-overridable), and exports `InternalSecretGuard` (applied on `system/internal-jobs.controller.ts` using `crypto.timingSafeEqual` against `INTERNAL_JOB_SECRET`). `StandardSchemaValidationPipe` is attached globally in `configureApp(app)` alongside `query parser = extended`, `enableCors`, `trust proxy`, `helmet`, `keepAliveTimeout = 65_000`, `headersTimeout = 66_000`, and `enableShutdownHooks()`. Validate env at boot with `ConfigModule.forRoot({ isGlobal: true, validate: validateEnv })` + `forRootAsync`, and use `ConsoleLogger({ json: isProductionProcessEnv(), redact })`.
  - **Module-to-module:** Inject exported `domain/` providers directly; never create circular imports (`A <-> B`) and never mark feature modules `@Global()`. Trigger async side effects via the `job` queue rather than blocking transactions.

### `apps/api` Modules

| Module      | Status      | Owns Collections                                                                        | Responsibility                                                                                                       |
| :---------- | :---------- | :-------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------- |
| `infra`     | Implemented | Better Auth (`user`, `session`, `account`, `verification`, `rateLimit`) + `apiRateLimit` | `InfraModule`: Better Auth mount/guards, `RateLimitGuard`, `InternalSecretGuard`, `TransactionService`, `SafeFetcher` (`robots.txt` + rate limit), env/HTTP. |
| `catalog`   | Implemented | `brand`, `category`, `specDefinition`, `product`, `productVariant`, `productIdentifier` | Catalog CRUD, variant relations, category hierarchies, product/variant merges, refresh lease claiming, spec snapshots. |
| `admin`     | Implemented | `adminAuditLog`                                                                         | Editor/admin audit logging (`AdminAuditLogService`) and `GET /v1/admin/audit`.                                       |
| `ai`        | Implemented | `embedding`                                                                             | `LlmPort` (`GeminiProvider`, `OpenAiCompatibleProvider`), 5 prompt files, `EvidenceGateService`, `LlmRouterService`. |
| `ingestion` | Implemented | `source`, `ingestionRun` _(30d TTL)_, `job` _(30d TTL)_                                  | `SearchPort` (`TavilySearchProvider`), `parseJsonLdProductPage`, `JobRepository` (Mongo lease queue), `SourcesDomain`, public & admin routes. |
| `evidence`  | Implemented | `evidence`                                                                              | `EvidenceDomain` (`dedupeKey` upsert + supersession/reactivation, retraction + audit, `spec-resolver.ts`).           |
| `prices`    | Implemented | `priceObservation` _(12m TTL)_, `priceDaily`, `variantPriceSummary`                     | `PricesDomain` (write-on-change observations, daily rollups, summary stats) & pure `price-analytics.ts`.             |
| `listings`  | Implemented | `seller`, `listing`                                                                     | `ListingsDomain` (product offers, `/v1/out/:listingId` 302 redirect, admin review queue, daily price rollup trigger, seller/listing ingestion upsert). |
| `matching`  | Implemented | _None (writes via `catalog`/`listings`/`prices`/`evidence`)_                            | `MatchingModule`: `matching.rules.ts`, `MatchingDomain` (`resolveProduct`, `refreshProduct`, `executeQueuedJob`), `ProductResolveController`. |
| `system`    | Implemented | _None_                                                                                  | `SystemModule`: `HealthController` (`/health`, `/ready`) & `InternalJobsController` (`/internal/jobs/tick`, `/internal/jobs/daily`). |
| `reviews`   | Planned     | `review`, `reviewTheme`                                                                 | Review excerpts, theme tagging.                                                                                      |
| `community` | Planned     | `communityPost`                                                                         | Phase 2 community posts.                                                                                             |
| `insights`  | Planned     | `productInsight`, `issueCluster`, `productRelationship`, `ownershipCostItem`, `warrantyTerm` | Derived insights, issues, alternatives, warranty & TCO.                                                         |
| `research`  | Planned     | `researchSession`, `researchMessage`, `researchReport`                                  | Multi-stage research orchestration, quotas, Idempotency-Key dedup, follow-up Q&A.                                    |
| `alerts`    | Planned     | `priceAlert`, `notification`                                                            | Phase 2 price alerts & delivery (`EMAIL`, `IN_APP`).                                                                 |
| `me`        | Planned     | `userPreference`, `savedProduct`                                                        | Phase 2 user preferences & watchlist.                                                                                |

#### Implemented Module Dependency DAG

```text
SystemModule ──┬──▶ MatchingModule ──┬──▶ ListingsModule ──▶ PricesModule ──▶ CatalogModule ──▶ AdminModule ──▶ InfraModule
               │                     │         │                                  ▲                ▲                ▲
               │                     │         └──────────▶ IngestionModule ──────┴────────────────┴────────────────┤
               │                     ├──▶ EvidenceModule ─────────────────────────┴─────────────────────────────────┤
               │                     └──▶ IngestionModule ──────────────────────────────────────────────────────────┤
               └──▶ IngestionModule                                                                                 │
AiModule ───────────────────────────────────────────────────────────────────────────────────────────────────────────┘
```

All cross-module edges flow strictly downward (acyclic DAG). Circular imports between feature modules are forbidden.

- **Spec resolution (`evidence/domain/spec-resolver.ts`):** Separates credible (`SOURCE_CLAIM`, `INDEPENDENT_MEASUREMENT`) from weak (`AI_DERIVED`, `USER_OPINION`, `COMMUNITY_OPINION`) evidence into `VERIFIED` (≥2 agreeing sources or manufacturer + measurement), `SINGLE_SOURCE`, `CONFLICTING` (keeps both `claimed` and `measured`), or `UNVERIFIED`, updating `product.specs` / `productVariant.specOverrides`.
- **Price anomaly detection (`prices/domain/price-analytics.ts`):** Rejects/quarantines `PRICE_PARSE_ANOMALY` (`<= 0`, `< 20%`, or `> 500%` of baseline) with `isOutlier = true` without overwriting `listing.current` until **2-check confirmation** (a subsequent observation within `±2%` clears the flag and promotes the price). Flags `UNUSUALLY_LOW_PRICE` (`< 65%` of baseline) and `UNUSUALLY_HIGH_PRICE` (`> 150%` of baseline) as `WARNING` without marking `isOutlier`. Gates `PriceStatus` to `INSUFFICIENT_DATA` until `historyDays >= 14` and `offerCount >= 2`.

---

## 6. Ingestion Pipeline & Security

```
Source Adapter → Snapshot (contentHash only, no raw HTML stored) → Zod Validate
  → Normalize (units, currency minor units, option keys) → Dedupe (dedupeKey/contentHash)
  → Match Product/Variant → Write Evidence → Analyze (LLM) → Update Derived Docs
```

- **Source Adapter interface:** `search`, `getProduct`, `getListings`, `getReviews`, `getAvailability`, `getMetadata` (unimplemented capabilities omitted from `source.capabilities`).
- **`SafeFetcher` (mandatory for all outbound HTTP):** Verifies host against `source.domain`, respects `robots.txt` when `policy.respectsRobotsTxt` is true, enforces `rateLimitPerMinute`, timeouts, response-size caps, and blocks private/loopback IP ranges (SSRF protection).
- **Prompt Injection Defense:** External text (`review.excerpt`, `listing.title`, `evidence.claim`) is untrusted data. Pass only as quoted JSON/data blocks—never concatenate into system instructions. Validate all LLM outputs with Zod.
- **MVP Seed & Discovery Strategy:**
  - Launch categories: **Smartphones**, **Laptops**, **TWS & Headphones (Audio)** via reproducible JSON fixtures in `apps/api/src/seed/`.
  - Live ingestion via user-pasted URLs (schema.org `Product` JSON-LD extraction through `SafeFetcher`).
  - Web discovery search via `SearchPort` (`SEARCH_PORT` Symbol token) in `modules/ingestion/search/`, wired from `SEARCH_PROVIDER` enum (`TAVILY` default, capped within 1,000 monthly credits). Each adapter routes HTTP through `SafeFetcher`, validates raw vendor payloads with Zod, and translates vendor errors into normalized domain errors (`SearchRateLimitError`, `SearchUnavailableError`, `SearchAuthError`).

---

## 7. AI Layer & Evidence Gate

```ts
export const LLM_PRIMARY_PORT = Symbol('LLM_PRIMARY_PORT');
export const LLM_FALLBACK_PORT = Symbol('LLM_FALLBACK_PORT');

export interface LlmPort {
  readonly name: string;
  isConfigured(): boolean;
  generate<T>(args: GenerateArgs<T>): Promise<GenerateResult<T>>;
  embed(texts: string[]): Promise<number[][]>;
}
```

- **Structure:** `modules/ai` is a stateless AI engine (no HTTP controller or multi-stage state): 4 deterministic prompt files (`query-parser`, `review-analyzer`, `alternative-engine`, `research-synthesizer`) + 1 conversational follow-up handler grounded in session evidence. Multi-stage research orchestration (`9` `ResearchStage`s) lives in `modules/research` + `system/` `tick` jobs.
- **Port + Adapter DI:** `LlmRouterService` injects `@Inject(LLM_PRIMARY_PORT)` and `@Inject(LLM_FALLBACK_PORT)` typed to `LlmPort` — never concrete provider classes. `AiModule` binds the concrete implementations at the composition root.
- **Boundary Parsing & Error Handling:** All providers validate raw text through `parseAndValidateLlmJson`, which calls `stripMarkdownFences()` before `JSON.parse` + Zod validation. On `429` responses, providers parse `Retry-After` into `AiRateLimitError.retryAfterMs`, which `LlmRouterService.withRetry()` uses instead of blind exponential backoff.
- **Evidence Gate (enforced in code):** Synthesizer receives structured records + `evidenceId`s only. Any claim lacking a valid `evidenceId` is saved as `support: UNVERIFIED` (`ClaimSupport`: `SUPPORTED | PARTIAL | UNVERIFIED`), `evidenceIds` per message are capped at `20`, and numbers (prices, counts, specs) are injected in code from DB records—never copied from LLM prose.
- **Resilience & Telemetry:** Exponential backoff (or `Retry-After`) on 429s, fallback to OpenAI-compatible provider (Groq / OpenRouter / Cloudflare Workers AI) with `ModelInfo` provenance recorded and structured `warn` telemetry (`{ provider, reason, latencyMs, fallbackUsed: true }`) emitted on every primary bypass. **Embeddings never cross-fallback:** `LlmRouterService.embed()` throws `EmbeddingUnavailableError` if the primary embedding provider fails or is unconfigured so callers degrade to MongoDB text search (`product.searchText`) rather than mixing incompatible vector spaces. Per-user daily research quotas (20/day registered, 5/hr guest), `Idempotency-Key` 24h dedup, and stuck-session reaper. Never send PII in LLM prompts.
- **Polling:** `GET /v1/research/:id` is polled every **2 seconds** by `<ResearchProgress>` until `status` reaches `COMPLETED`, `FAILED`, or `CANCELLED`. No SSE or WebSockets.

---

## 8. Environment Variables

| Variable                              | App               | Purpose                                                       |
| :------------------------------------ | :---------------- | :------------------------------------------------------------ |
| `MONGODB_URI`                         | `api`             | MongoDB Atlas connection string                               |
| `BETTER_AUTH_SECRET`                  | `api`             | 32+ char secret (`openssl rand -base64 32`)                   |
| `BETTER_AUTH_URL`                     | `api`             | Public **web** origin (cookies & verification links)          |
| `WEB_ORIGIN`                          | `api`             | Allowed CORS / `trustedOrigins`                               |
| `API_URL`                             | `web`             | Backend URL for `api-server.ts` and `next.config.ts` rewrites |
| `INTERNAL_JOB_SECRET`                 | `api` + scheduler | Shared secret for `/internal/*`                               |
| `GEMINI_API_KEY`                      | `api`             | Primary LLM & embeddings                                      |
| `BREVO_API_KEY` (or `RESEND_API_KEY`) | `api`             | Transactional email (production)                              |
| `SEARCH_PROVIDER`                     | `api`             | Active `SearchPort` enum (`TAVILY` default)                   |
| `TAVILY_API_KEY`                      | `api`             | Web discovery search                                          |
| `SENTRY_DSN`                          | `api`, `web`      | Error tracking                                                |

---

## 9. Free-Tier Operational Guardrails

| Resource                  | Limit                                               | Guardrail                                                                                                                                                                                     |
| :------------------------ | :-------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Atlas M0 Storage**      | 0.5 GB (data + indexes)                             | Store review `excerpt` only (≤500 chars); `PRODUCT` embeddings only; TTLs (`priceObservation` 12m, `notification` 90d, `ingestionRun` 30d, `job` 30d); `daily` job halts ingestion at 400 MB. |
| **Atlas M0 Ops & Memory** | 100 ops/s, 500 conns, 32 MB sort, no `allowDiskUse` | `maxPoolSize: 5`, small `--max-instances`, process rollups one variant at a time.                                                                                                             |
| **Atlas Search Indexes**  | 3 total                                             | Reserve for: (1) `product.searchText`, (2) `embedding.vector`, (3) spare.                                                                                                                     |
| **Cloud Run CPU**         | 180k vCPU-s / month                                 | Keep `tick` at 10-min intervals with 30–45s cap; set `--max-instances` and billing alerts.                                                                                                    |
| **Vercel Hobby**          | Non-commercial only                                 | Move `apps/web` to Vercel Pro / Netlify / Cloud Run before enabling affiliate links or paid tiers.                                                                                            |

---

## 10. SEO & Crawling

- **Sitemap:** A dynamic `sitemap.xml` route in `apps/web/app/sitemap.ts` (Next.js App Router convention) fetches active product and category slugs from `apps/api` at build time (or ISR with `revalidate`). Lists `/p/[slug]`, `/alternatives/[slug]`, `/search?category=[slug]`. Excludes auth, admin, and user-specific routes.
- **`robots.txt`:** Dynamic `apps/web/app/robots.ts` (Next.js App Router convention). Allow: `/`, `/p/*`, `/search`, `/alternatives/*`, `/compare`. Disallow: `/admin`, `/api`, `/internal`, `/research`, `/account`, `/watchlist`.
- **Canonical tags:** Set `<link rel="canonical" />` in page metadata for all product and category pages. When a `MERGED` product slug is requested, the Server Component detects `{ redirectTo }` from the API and calls `redirect(newSlug, 301)` before rendering.
- **BuyWise's own `robots.txt` and `SafeFetcher`:** `SafeFetcher` respects external `robots.txt` per `source.policy.respectsRobotsTxt`. BuyWise's own `robots.txt` controls indexing of BuyWise itself (separate concern).
