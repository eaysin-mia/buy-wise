# BuyWise — System Architecture (`docs/ARCHITECTURE.md`)

Modular monolith on a zero-cost stack. See also:

- Data & indexes: [`docs/DATA_MODEL.md`](file:///home/eaysin/workspace/buy-wise/docs/DATA_MODEL.md)
- REST API surface: [`docs/API_SPEC.md`](file:///home/eaysin/workspace/buy-wise/docs/API_SPEC.md)
- Design system & UI: [`docs/DESIGN.md`](file:///home/eaysin/workspace/buy-wise/docs/DESIGN.md)
- Product requirements: [`docs/PRD.md`](file:///home/eaysin/workspace/buy-wise/docs/PRD.md)

---

## 1. Tech Stack & Versions

| Layer                             | Choice                                                                                                            | Notes                                                                                                                                                |
| :-------------------------------- | :---------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Monorepo**                      | Turborepo `2.11+` + `pnpm`                                                                                        | `Node.js 24.x`                                                                                                                                       |
| **Frontend (`apps/web`)**         | Next.js `16.4.x` (App Router), React `19`, Tailwind CSS `4.3.x`, `@workspace/ui`                                  | Uses `proxy.ts` (`getSessionCookie` from `better-auth/cookies`). TanStack Query for client state/polling.                                            |
| **Shared UI (`packages/ui`)**     | `@workspace/ui` (shadcn/ui `base-nova` / Base UI, ReUI, Better Auth UI)                                           | Shared UI primitives (`@workspace/ui/components/*`), `cn()` (`@workspace/ui/lib/utils`), and Tailwind v4 theme tokens (`@workspace/ui/globals.css`). |
| **Backend (`apps/api`)**          | NestJS `12.6.x` (ESM, Express), Mongoose                                                                          | `StandardSchemaValidationPipe` (`@nestjs/common`) with `@buywise/dtos`. Vercel NestJS service. Vitest + oxlint.                                      |
| **Shared DTOs (`packages/dtos`)** | `@buywise/dtos` (Zod + `z.infer`)                                                                                 | Root primitives (`@buywise/dtos`) + 1-to-1 domain subpaths (`@buywise/dtos/<module>`). Never `class-validator`.                                      |
| **Database**                      | MongoDB `8.0` (Atlas Free M0) · Mongoose `9.13.x` / `mongodb` driver `7.9.x` (single pool)                        | 3-node replica set (`withTransaction()` via opaque `TransactionContext`). No Redis, no BullMQ.                                                       |
| **Auth**                          | Better Auth `1.7.29` + `@better-auth/mongo-adapter`                                                               | Native `toNodeHandler(auth)` mount in NestJS (`admin` + `anonymous` plugins); Google OAuth uses server-only API credentials.                           |
| **AI / Search / Email**           | Gemini API (free tier primary) + OpenAI-compatible fallback, Tavily, Resend / Brevo (dev: console logger), Sentry | Provider-abstracted via `LlmPort` / `SearchPort` / `EmailPort` Port + Adapter pattern.                                                               |

---

## 2. System Shape & End-to-End Request Flow

```markdown
Browser (same-origin only: https://<vercel-project-host>/_)
│
▼
Vercel Services (Hobby)
├─ /v1/_ and /api/* ────────────────► NestJS 12 (apps/api)
│ ├─ Better Auth + global middleware (/api/auth/* + x-request-id)
│ ├─ Modules at /v1/* (controller → application → domain + repositories)
│ ├─ /internal/jobs/* rewrites to the API but requires INTERNAL_JOB_SECRET
│ ├─ Gemini · fallback LLM · Tavily · Resend / Brevo · Sentry
│ └─ MongoDB Atlas Free (M0)
├─ all other paths ─────────────────► Next.js 16 (apps/web)
└─ web server functions ────────────► API_URL service binding to API (runtime only)
```

### API Communication & Auth Flows

- **Server-side (`apps/web/lib/api-server.ts`, `import "server-only"`):** Used in Server Components and Server Actions. Reads the Vercel-injected `API_URL` binding at request time, forwards incoming cookies/auth headers to NestJS, supports Next.js `next.tags` caching + `revalidateTag()`, and parses responses/errors against `@buywise/dtos`.
- **Client-side (`apps/web/lib/api-client.ts`):** Uses same-origin `/api/*` and `/v1/*` paths (`credentials: "include"` and `Idempotency-Key` headers). Vercel's top-level service rewrites route these paths directly to the API service; local Next.js development retains its local API rewrites. This keeps session cookies first-party (`SameSite=Lax`) for Safari ITP.
- **Web API & Query Layer (`constants/api-routes.ts` → `lib/api-client.ts` → `features/<module>/lib/api.ts` → `features/<module>/hooks/{queries.ts,mutations.ts}` → JSX):**
  - `features/<module>/lib/api.ts` exports pure async functions (no React) that import Zod schemas + `z.infer` types from `@buywise/dtos/<module>` and validate API responses at runtime.
  - `features/<module>/hooks/queries.ts` defines a Query Key Factory, TanStack Query v5 `queryOptions()` (shared between Server `prefetchQuery` and Client `useQuery`), and custom `useQuery` hooks; `features/<module>/hooks/mutations.ts` defines `useMutation` hooks. Feature-local pure helpers live in `features/<module>/utils/`. Types flow automatically from `lib/api.ts` without duplicating DTOs in hooks.
- **Guest research:** First research request triggers `authClient.signIn.anonymous()`, creating a real Better Auth user with `isAnonymous = true`.
- **Client IP forwarding:** Set `advanced.ipAddress.ipAddressHeaders` / `trustedProxies` to the real proxy header (`x-real-ip` vs `x-forwarded-for` — verify on Vercel → Cloud Run deploy).
- **Affiliate redirect exception (`/v1/out/:id`):** This endpoint returns a `302` to an external seller URL. Vercel routes `/v1/*` directly to the API service, so the browser follows the backend redirect without a Next.js rewrite.
- **Vercel Node ESM:** The API service uses the monorepo root with `apps/api/src/main.ts` as its entrypoint, keeping Vercel's NestJS adapter on the standard `bootstrap()` / `app.listen()` path while preserving the API's dependency location. Call `bootstrap()` without top-level `await` so Vercel can capture the HTTP server's `listen()` during module initialization. The root package is ESM so Vercel's service builder emits the TypeScript entrypoint as ESM; root CommonJS config files use `.cjs`. Keep `@nestjs/config` on its Nest 12 release line; the CommonJS 4.x line is incompatible with Nest 12's ESM-only packages.

---

## 3. Better Auth Native Mounting

Mount Better Auth **natively** inside `configureApp()` (invoked from `apps/api/src/main.ts` and shared with tests). Do **not** use `@thallesp/nestjs-better-auth` and do **not** use a NestJS `@Controller` for `/api/auth/*` (NestJS body parsing corrupts Better Auth's request stream for OAuth and credential flows). Share Mongoose's single underlying `MongoClient` (`getConnectionToken()` -> `connection.getClient()`) with `createAuthInstance(client, env)` inside `InfraModule` rather than opening a second pool.

**Correct lifecycle (`main.ts` -> `configureApp()`):**

```ts
// main.ts
const app = await NestFactory.create(AppModule, {
  bodyParser: false,
  logger: new ConsoleLogger({ json: isProductionProcessEnv(), redact: [...] }),
});
configureApp(app, { webOrigin, auth });

// configure-app.ts
// 1. CORS (WEB_ORIGIN, credentials: true), trust proxy, extended query parser, helmet(), requestIdMiddleware
// 2. Mount Better Auth on raw Express 5 BEFORE JSON parsing:
server.all('/api/auth/*splat', toNodeHandler(auth));
// 3. Re-enable express.json({ limit: '1mb' }) & express.urlencoded({ extended: true }) for Nest routes
// 4. Global StandardSchemaValidationPipe, timeouts (30s/65s/66s), enableShutdownHooks()
```

`AuthSessionSchema` (`@buywise/dtos/auth`) accepts `z.union([z.string(), z.date()])` for `expiresAt` and `banExpires` because server-side `AuthGuard` validates Better Auth's in-process `Date` values directly while `apps/web` receives ISO datetime strings over HTTP JSON.

- Implement lightweight `AuthGuard` + `@Session()`, `@Public()`, `@OptionalAuth()`, and `@Roles()` decorators in `infra/auth/` calling `auth.api.getSession({ headers: fromNodeHeaders(req.headers) })`, bypassing `cookieCache` (`disableCookieCache: true`) whenever `@Roles(...)` metadata is present so role changes/bans take effect immediately, and rejecting active `banned` accounts with `403 Forbidden`.
- Configure Better Auth (`better-auth/plugins/admin`, `better-auth/plugins/admin/access`, `better-auth/plugins/anonymous`) with the Google social provider (`GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` from validated API configuration), explicit roles (`user`, `editor`, `admin`), `anonymous({ emailDomainName: 'anonymous.buywise.invalid' })`, `cookieCache` (`maxAge: 60s`), `rateLimit.customRules`, `emailVerification` (`sendOnSignUp`, `sendOnSignIn`, `autoSignInAfterVerification`), `useSecureCookies` in production, and derived `AppRole = UserRole` (`@buywise/dtos`) in `apps/web/features/auth/rbac.ts`. Google credentials are required outside tests and never belong in web-public configuration.
- Webhooks in `system/` that need raw body for signature verification: use `express.raw({ type: 'application/json' })` on those specific routes, not globally.
- `apps/web` uses `createAuthClient` only; never mount Better Auth server handlers in Next.js.
- In `apps/web/proxy.ts`, check cookie existence via `getSessionCookie(request)` from `better-auth/cookies` for optimistic route gating; enforce real auth in Server Components/API.
- **Transactional & Auth Email (`infra/email/`):** `InfraModule` exports `EMAIL_PORT` (`createEmailPort()` over `EMAIL_PROVIDER`: `'RESEND' | 'BREVO'`), shared by Better Auth (`sendVerificationEmail`, `sendResetPassword`, `sendChangeEmailConfirmation`, `sendDeleteAccountVerification` using escaped HTML + plain-text templates in `infra/email/templates/`) and `AlertsModule`. When no provider API key is set in non-production, adapters log `[DEV EMAIL]` to console; in production, `ResendEmailAdapter` sends multi-part `html` + `text` with `idempotencyKey` and bounded retries on `429`/`5xx`/network errors.
- **Security headers (`next.config.ts`):** Add `Content-Security-Policy`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`.
- **Production CORS:** The web and API share the Vercel project origin. `WEB_ORIGIN` and `BETTER_AUTH_URL` default to the Vercel production or preview host when system environment variables are enabled. Verify `credentials: "include"` on all `api-client.ts` calls and test authentication on the deployed host.

---

## 4. Background Jobs (MongoDB Queue)

Vercel Hobby functions scale to zero, so in-process `setInterval` workers will not run reliably. Do **not** use Redis/BullMQ or uptime keep-alive pings.
The Hobby Node.js function limit is 300 seconds. Research fast-path execution is therefore bounded by the runtime deadline and must persist state before it can be terminated. MongoDB job records provide durable retry state, but they do not execute themselves; without a tick invocation or persistent worker, automatic recovery is not guaranteed.

Use the MongoDB `job` collection (atomic `findOneAndUpdate` leases with `lockedUntil`) with the implemented scheduled endpoints in `apps/api/src/system/`:

| Job     | Schedule           | Endpoint                    | Work                                                                                                                     |
| :------ | :----------------- | :-------------------------- | :----------------------------------------------------------------------------------------------------------------------- |
| `tick`  | Every 15 min       | `POST /internal/jobs/tick`  | Listing refresh, review ingestion, stalled/retry research stages, alert evaluation, notifications (35s budget per tick). |
| `daily` | Daily at 03:00 UTC | `POST /internal/jobs/daily` | Price rollups and Atlas M0 storage guard.                                                                                |

Static Vercel path schedules trigger the existing protected `/internal/jobs/*`
endpoints. `buywise-tick` runs every 15 minutes and `buywise-daily` runs at
03:00 UTC. Set `INTERNAL_JOB_SECRET` and `CRON_SECRET` to the same secret
value; direct callers use `x-internal-secret`, while Vercel path schedules use
the matching Bearer credential. The routes remain protected and execute no work
when authentication is missing or invalid.

The MongoDB `job` repository claims work under atomic leases (`lockedUntil`),
reclaims expired leases, applies retry/backoff state, and supports skipped or
dead-letter outcomes. Scheduled handlers run under a bounded tick budget:

- `tick` records reclaimed jobs, reaped research sessions, processed jobs,
  failed jobs, skipped work, retry count, duration, outcome, and request ID.
- `daily` records whether the storage ceiling skips work or the rollup
  succeeds, plus variant count, duration, retry count, skipped work, outcome,
  and request ID.

Scheduled start and finish events use privacy-safe fields only. They must not
include credentials, raw prompts, search text, provider response bodies, user
queries, evidence text, or personal identifiers.

> **Interactive research latency:** `POST /v1/research` and `POST /v1/products/resolve` must start fast-path research stages immediately (background execution within the request/worker lifecycle) rather than waiting up to 15 minutes for the next `tick` schedule. `tick` acts as the retry/recovery worker if an in-flight research job stalls or times out.

**Research latency attribution:** Request acceptance and each research stage emit privacy-safe structured timing events correlated with `x-request-id` and `sessionId`. Search and LLM provider attempts also emit provider, outcome, and elapsed milliseconds. Raw research text, prompts, credentials, and vendor response bodies must not enter logs.

**Provider execution budgets:** LLM calls accept a bounded timeout and stop retries/fallback attempts when less than one second remains for a safe attempt. Tavily search requests receive a bounded fetch timeout. Provider implementations remain vendor-abstracted; no provider details or retry state may leak into domain/application code.

**AI quality evaluation:** The deterministic evaluator loads golden fixtures
and versioned thresholds, evaluates matching/evidence/provider outcomes and
privacy constraints, writes a privacy-safe JSON report, and blocks configured
quality failures. Normal evaluation invokes no live provider or external
website. P50/P95 latency and provider cost remain unavailable until real
observations exist.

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
│        │   ├── <module>.module.ts       # @Module wiring; exports application/ & ports ONLY (never repositories, never @Global)
│        │   ├── <module>.controller.ts   # Thin HTTP transport: guards, StandardSchemaValidationPipe, calls application/ only
│        │   ├── application/             # @Injectable() orchestrators (<module>.service.ts / focused *.use-case.ts) + TransactionContext
│        │   ├── domain/                  # 100% pure rules, normalizers, parsers, AppDomainError subclasses (zero Nest/Mongoose)
│        │   └── repositories/            # Module-private MongoDB schemas, *.mapper.ts (ObjectId/Date -> DTO), *.repository.ts
│        ├── infra/                       # Shared MongoClient AUTH_INSTANCE, TransactionService, AuthGuard,
│        │                                # RolesGuard, InternalSecretGuard, SafeFetcher, HttpExceptionFilter, requestIdMiddleware
│        │   ├── auth/                    # AuthGuard, RolesGuard, InternalSecretGuard, Better Auth instance
│        │   ├── database/                # TransactionService (opaque TransactionContext), cursor-pagination, mongo-errors
│        │   ├── errors/                  # Framework-free AppDomainError & AppErrorKind
│        │   ├── http/                    # configureApp(), HttpExceptionFilter (requestId + AppErrorKind map), requestIdMiddleware, url-utils
│        │   ├── rate-limit/              # RateLimitGuard, RateLimitService (apiRateLimit TTL), RateLimitBucketSchema, @RateLimit/@SkipRateLimit
│        │   ├── env.ts                   # Zod apiEnvSchema + validateEnv() / apiEnvFromConfig()
│        │   ├── infra.module.ts          # Leaf infra module — imported explicitly by feature modules (forRoot sits in AppModule)
│        │   ├── infra.errors.ts          # SafeFetchBlockedError, SafeFetchRateLimitError, RateLimitExceededError
│        │   └── safe-fetcher.service.ts  # SSRF guard: allowlist, IP/DNS private-IP block, robots.txt cache, per-domain rate limit, timeout, streaming 2 MB cap
│        ├── system/                      # HealthController (/health, shutdown-aware /ready) & InternalJobsController (application/ facades only)
│        ├── seed/                        # Isolated SeedModule (no ObserveModule/HTTP) + reproducible JSON fixtures
│        ├── app.module.ts
│        └── main.ts
├─ packages/
│  ├─ dtos/                              # Compiled leaf package: explicit "exports" ("types": ./src/*.ts, "default": ./dist/*.js)
│  │  └─ src/
│  │     ├── index.ts, primitives.ts, enums.ts, error-codes.ts, money.dto.ts, pagination.dto.ts
│  │     └── <subpath>/                  # admin, ai, auth, catalog, evidence, listings, matching, prices, research, sources
│  ├─ ui/                                # @workspace/ui: shadcn/ui (base-nova/Base UI), ReUI, Better Auth UI, globals.css theme tokens
│  └─ typescript-config/                 # Shared tsconfig bases
└─ docs/
```

### Layer, Type Placement & Boundary Rules

- **Keep it lean:** No speculative folders, empty directories, abstract base repositories, or in-process event buses unless required.
- **Type Placement & `@buywise/dtos` Lifecycle:**
  - `packages/dtos/package.json` exposes explicit entries in `"exports"` (`"types": "./src/*.ts"`, `"default": "./dist/*.js"`, never a `"./*"` wildcard), and `turbo.json` specifies `"typecheck": { "dependsOn": ["^build"] }`.
  - Root `@buywise/dtos` exports only cross-cutting primitives (`SlugSchema`, `ObjectIdStringSchema`, `IsoDateTimeSchema`, `CountryCodeSchema`, `CurrencyCodeSchema`), money helpers, cursor pagination (`CursorPaginationQuerySchema`, `createCursorPaginatedSchema`), `ErrorCode`, and cross-module enums. Feature schemas live under explicit subpaths (`modules/ingestion` maps to `@buywise/dtos/sources`; all other backend modules map 1-to-1).
  - Internal backend types (`TransactionContext`, `LlmPort`, `SearchPort`) belong in `apps/api/src/{infra,modules/<m>}/`; Mongoose types belong strictly inside `repositories/`. Frontend component props live beside components (`packages/ui/src/`, `apps/web/{components,features}/`); never create unvalidated duplicate API interfaces in `apps/web/types/`.
- **`packages/ui` (`@workspace/ui`):** Shared shadcn/ui (`base-nova` / Base UI), ReUI, Better Auth UI, and Tailwind v4 CSS tokens in `src/styles/globals.css`. Pure presentational leaf — **forbidden:** `next/*`, `apps/*`, `@buywise/dtos`, API calls, or Mongoose/NestJS imports.
- **`apps/web`:** Vertical feature slices (`constants/api-routes.ts` & `app-routes.ts` → `lib/{api-client,api-server,auth-client,env}` → `features/<m>/lib/api.ts` → `features/<m>/hooks/{queries,mutations}.ts` → components/`app/`). **Forbidden:** hardcoded `/v1/*` strings, manual `useQuery<T>`/`useMutation<T>` generics, `process.env` outside `lib/env.ts` & `next.config.ts`, Mongoose, or NestJS imports.
- **`apps/api` 4-Layer Architecture (`controller → application/ → pure domain/ + private repositories/`):**
  - `*.controller.ts`: Thin HTTP transport only; calls own `application/` service/use-case. Declare static routes before `:id`; set explicit `@HttpCode()`.
  - `application/<m>.service.ts` & `*.use-case.ts`: `@Injectable()` orchestration combining `repositories/`, pure `domain/`, other modules' exported `application/` facades, external Ports, and short `tx.withTransaction((tx) => ...)` using opaque `TransactionContext` (never `await` external HTTP/LLM calls inside transactions, never nest transactions).
  - `domain/`: 100% pure TypeScript (`*.rules.ts`, `*.normalizers.ts`, `*.parser.ts`, `*.errors.ts`, `price-analytics.ts`, `spec-resolver.ts`, `AppDomainError` with `AppErrorKind`). Zero `@nestjs/*`, `mongoose`, `express`, `fetch`, `TransactionService`, `SafeFetcher`, `RateLimitService`, or `repositories/`.
  - `repositories/`: Module-private Mongoose schemas, atomic owner-scoped `findOneAndUpdate`, Mongo `11000` handling, `TransactionService.unwrapSession(tx)`, and `*.mapper.ts` (`ObjectId`/`Date` → DTO). **Never** exported from `@Module`.
  - **NestJS 12 ESM, DI & Lifecycle rules:** Relative imports end in `.js`; never `import type` injected classes; never use `Scope.REQUEST` (`@Session()` instead); never add `@Global()` or `forwardRef()` or `modules/*/index.ts` barrels; use `APP_GUARD`/`APP_FILTER` with `useExisting`; `requestIdMiddleware` generates/validates `x-request-id` and `HttpExceptionFilter` maps `AppErrorKind` + logs `500`s with `requestId`. Enforced in `apps/api/src/__tests__/architecture-boundaries.spec.ts`.

### `apps/api` Modules

| Module      | Status      | Owns Collections                                                                             | Responsibility                                                                                                                                                                                                                                            |
| :---------- | :---------- | :------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `infra`     | Implemented | Better Auth (`user`, `session`, `account`, `verification`, `rateLimit`) + `apiRateLimit`     | `InfraModule`: single-pool `AUTH_INSTANCE`, `AuthGuard`/`RolesGuard`/`RateLimitGuard`/`InternalSecretGuard`, `TransactionService` (`TransactionContext`), `AppDomainError`/`HttpExceptionFilter`, `requestIdMiddleware`, `SafeFetcher`, `configureApp()`. |
| `catalog`   | Implemented | `brand`, `category`, `specDefinition`, `product`, `productVariant`, `productIdentifier`      | `CatalogService` + `MergeCatalogUseCase`: CRUD, `/v1/search`, variant relations, category hierarchies, product/variant merges, refresh lease claiming, spec snapshots.                                                                                    |
| `compare`   | Implemented | _None (reads via `catalog`/`evidence`/`prices`)_                                             | `CompareService` (`/v1/compare`): transparent merged-entity resolution and side-by-side variant spec/price comparison.                                                                                                                                    |
| `admin`     | Implemented | `adminAuditLog`                                                                              | `AdminAuditLogService` and `GET /v1/admin/audit`.                                                                                                                                                                                                         |
| `ai`        | Implemented | `embedding`                                                                                  | `LlmPort` (`GeminiProvider`, `OpenAiCompatibleProvider`), 5 prompt files, pure `evidence-gate.rules.ts`, `LlmRouterService`, `AiService`.                                                                                                                 |
| `ingestion` | Implemented | `source`, `ingestionRun` _(30d TTL)_, `job` _(30d TTL)_                                      | `SearchPort` (`TavilySearchProvider`), pure `jsonld-product.parser.ts` + `source.rules.ts`, `SourcesService`, `JobQueueService` (`@buywise/dtos/sources`).                                                                                                |
| `evidence`  | Implemented | `evidence`                                                                                   | `EvidenceService` (`dedupeKey` upsert + supersession/reactivation, atomic `recordSpecEvidenceBatch`, retraction + audit) & pure `spec-resolver.ts`.                                                                                                       |
| `prices`    | Implemented | `priceObservation` _(12m TTL)_, `priceDaily`, `variantPriceSummary`                          | `PricesService` (write-on-change observations, daily rollups, summary stats) & pure `price-analytics.ts`.                                                                                                                                                 |
| `listings`  | Implemented | `seller`, `listing`                                                                          | `ListingsService` (product offers, `/v1/out/:listingId` redirect via `outbound-url.rules.ts`, moderation, rollup trigger, seller/listing ingestion facade).                                                                                               |
| `matching`  | Implemented | _None (writes via `catalog`/`listings`/`prices`/`evidence`)_                                 | `EntityMatchingService`, `IngestUrlUseCase` (single atomic tx for seller + listing + price + batch evidence), `ResolveProductUseCase`, `RefreshProductUseCase`, pure `matching.rules.ts` & `matching.errors.ts`.                                          |
| `system`    | Implemented | _None_                                                                                       | `SystemModule`: `HealthController` (`/health`, `/ready`) & `InternalJobsController` (`/internal/jobs/tick`, `/daily` via `JobQueueService`/`ListingsService`/`RefreshProductUseCase`/`ResearchService`/`ResearchOrchestratorService`).                    |
| `seed`      | Implemented | _None (CLI context only)_                                                                    | Isolated `SeedModule` (no `ObserveModule`/HTTP controllers) seeding fixtures through `CatalogService`.                                                                                                                                                    |
| `reviews`   | Planned     | `review`, `reviewTheme`                                                                      | Review excerpts, theme tagging.                                                                                                                                                                                                                           |
| `community` | Planned     | `communityPost`                                                                              | Phase 2 community posts.                                                                                                                                                                                                                                  |
| `insights`  | Planned     | `productInsight`, `issueCluster`, `productRelationship`, `ownershipCostItem`, `warrantyTerm` | Derived insights, issues, alternatives, warranty & TCO.                                                                                                                                                                                                   |
| `research`  | Implemented | `researchSession`, `researchMessage`, `researchReport`                                       | Multi-stage research orchestration, quotas, Idempotency-Key dedup, share tokens, follow-up Q&A.                                                                                                                                                           |
| `alerts`    | Planned     | `priceAlert`, `notification`                                                                 | Phase 2 price alerts & delivery (`EMAIL`, `IN_APP`).                                                                                                                                                                                                      |
| `me`        | Planned     | `userPreference`, `savedProduct`                                                             | Phase 2 user preferences & watchlist.                                                                                                                                                                                                                     |

#### Implemented Module Dependency DAG

```text
SystemModule ──┬──▶ ResearchModule ──┬──▶ MatchingModule ──┬──▶ ListingsModule ──▶ PricesModule ──▶ CatalogModule ──▶ AdminModule ──▶ InfraModule
               │                     │                     │         │                                  ▲                ▲                ▲
               │                     ├──▶ AiModule ────────┼─────────┼──────────────────────────────────┴────────────────┴────────────────┤
               │                     │                     │         └──────────▶ IngestionModule ──────┴─────────────────────────────────┤
               │                     │                     ├──▶ EvidenceModule ─────────────────────────┴─────────────────────────────────┤
               │                     │                     └──▶ IngestionModule ──────────────────────────────────────────────────────────┤
               │                     └──▶ (Listings / Prices / Evidence / Catalog / Ingestion) ───────────────────────────────────────────┤
               └──▶ (MatchingModule / ListingsModule / IngestionModule) ──────────────────────────────────────────────────────────────────┘
CompareModule  ────▶ (CatalogModule / EvidenceModule / PricesModule / InfraModule)
```

All cross-module edges flow strictly downward (acyclic DAG) and import exported `application/` facades or Ports only. Circular imports and `forwardRef()` are forbidden.

#### Full-App Responsibility, Import Rules & Anti-Architecture Summary

- **Leaf packages:** `@buywise/dtos` (pure Zod + types), `@workspace/ui` (Base UI / styling), `@workspace/typescript-config` have zero dependencies on `apps/*`; `packages/dtos/src` has zero framework/UI/DB dependencies and `packages/ui/src` has zero `@buywise/dtos`, `next/*`, or backend imports.
- **No `as any` / `as unknown as` casts, zero `Scope.REQUEST`, zero `@Global()` modules, zero `modules/*/index.ts` barrels, zero `process.env` reads outside `apps/api/src/infra/env.ts` & `apps/web/lib/env.ts` (`next.config.ts`).** See `AGENTS.md` §5 for the complete per-layer Allow/Forbid matrix enforced by `apps/api/src/__tests__/architecture-boundaries.spec.ts`.

- **Spec resolution (`evidence/domain/spec-resolver.ts`):** Separates credible (`SOURCE_CLAIM`, `INDEPENDENT_MEASUREMENT`) from weak (`AI_DERIVED`, `USER_OPINION`, `COMMUNITY_OPINION`) evidence into `VERIFIED` (≥2 agreeing sources or manufacturer + measurement), `SINGLE_SOURCE`, `CONFLICTING` (keeps both `claimed` and `measured`), or `UNVERIFIED`, updating `product.specs` / `productVariant.specOverrides`.
- **Price anomaly detection (`prices/domain/price-analytics.ts`):** Rejects/quarantines `PRICE_PARSE_ANOMALY` (`<= 0`, `< 20%`, or `> 500%` of baseline) with `isOutlier = true` without overwriting `listing.current` until **2-check confirmation** (a subsequent observation within `±2%` clears the flag and promotes the price). Flags `UNUSUALLY_LOW_PRICE` (`< 65%` of baseline) and `UNUSUALLY_HIGH_PRICE` (`> 150%` of baseline) as `WARNING` without marking `isOutlier`. Gates `PriceStatus` to `INSUFFICIENT_DATA` until `historyDays >= 14` and `offerCount >= 2`.

---

## 6. Ingestion Pipeline & Security

```markdown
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
  - Web discovery search via `SearchPort` (`SEARCH_PORT` Symbol token) in `modules/ingestion/search/`, wired from `SEARCH_PROVIDER` enum (`TAVILY` default, capped within 1,000 monthly credits), plus `source-registry.ts` domain weighting and Tavily `extract()` for deep evidence retrieval. Each adapter routes HTTP through `SafeFetcher`, validates raw vendor payloads with Zod, and translates vendor errors into normalized domain errors (`SearchRateLimitError`, `SearchUnavailableError`, `SearchAuthError`).

---

## 7. AI Layer & Evidence Gate

```ts
export const LLM_PRIMARY_PORT = Symbol("LLM_PRIMARY_PORT")
export const LLM_FALLBACK_PORT = Symbol("LLM_FALLBACK_PORT")

export interface LlmPort {
  readonly name: string
  isConfigured(): boolean
  generate<T>(args: GenerateArgs<T>): Promise<GenerateResult<T>>
  streamText?(args: StreamTextArgs): AsyncIterable<string>
  embed(texts: string[]): Promise<number[][]>
}
```

- **Structure & Intent Routing:** `modules/ai` is a stateless AI engine (no HTTP controller or multi-stage state): 4 deterministic prompt files (`query-parser`, `review-analyzer`, `alternative-engine`, `research-synthesizer`) + 1 conversational follow-up handler (JSON + streaming SSE) grounded in session evidence. `query-parser` classifies `isMetaHelp` (platform capability questions answered immediately with `META_HELP` notice and starter prompts, zero quota charge), `isOutOfScope`, and AI-decided clarifications (`needsClarification`). Multi-stage research orchestration (`9` `ResearchStage`s) lives in `modules/research` + `system/` `tick` jobs, routed by `PIPELINE_MODES` (`QUICK` skips `COLLECT_REVIEWS`, `COLLECT_COMMUNITY`, and `FIND_ALTERNATIVES`).
- **Port + Adapter DI:** `LlmRouterService` injects `@Inject(LLM_PRIMARY_PORT)` and `@Inject(LLM_FALLBACK_PORT)` typed to `LlmPort` — never concrete provider classes. `AiModule` binds the concrete implementations at the composition root.
- **Boundary Parsing & Error Handling:** All providers validate raw text through `parseAndValidateLlmJson`, which calls `stripMarkdownFences()` before `JSON.parse` + Zod validation. On `429` responses, providers parse `Retry-After` into `AiRateLimitError.retryAfterMs`, which `LlmRouterService.withRetry()` uses instead of blind exponential backoff.
- **Evidence Gate & Typed Block Contract (enforced in code):** Synthesizer receives structured records + `evidenceId`s only and outputs typed response **blocks** (`clarify`, `verdict`, `summary`, `price`, `sellers`, `specs`, `conflict`, `issues`, `alternatives`, `fit`, `notice`, `sources`, `followups`), with section ordering adapted to `mode` (`QUICK`, `COMPARE`, `REQUIREMENTS`). Any claim lacking a valid `evidenceId` is saved as `support: UNVERIFIED` (`ClaimSupport`: `SUPPORTED | PARTIAL | UNVERIFIED`), `evidenceIds` per message are capped at `20`, and numbers (prices, counts, specs) are injected in code via typed tokens (`{{money:...}}`, `{{count:...}}`, `{{spec:...}}`) from DB records—never copied from LLM prose. Code deterministically emits `NoticeCode` alerts (e.g., `PRICES_UNDATED`, `NO_LOCAL_LISTINGS`, `HARD_CONSTRAINT_UNVERIFIED`, `META_HELP`, `OUT_OF_SCOPE`), rendered in `<NoticeBar>`, and prompts match the user's input language (`English`, `Bangla`, `Banglish`) while keeping schema keys/enums in English.
- **Resilience & Telemetry:** Exponential backoff (or `Retry-After`) on 429s, fallback to OpenAI-compatible provider (Groq / OpenRouter / Cloudflare Workers AI) with `ModelInfo` provenance recorded and structured `warn` telemetry (`{ provider, reason, latencyMs, fallbackUsed: true }`) emitted on every primary bypass. `LlmRouterService.streamText()` propagates `AbortSignal` and falls back to the secondary provider only before the first chunk is yielded. **Embeddings never cross-fallback:** `LlmRouterService.embed()` throws `EmbeddingUnavailableError` if the primary embedding provider fails or is unconfigured so callers degrade to MongoDB text search (`product.searchText`) rather than mixing incompatible vector spaces. Per-user daily research quotas (20/day registered, 5/hr guest), `Idempotency-Key` 24h dedup, and stuck-session reaper. Never send PII in LLM prompts.
- **Progress Polling & Follow-up Streaming:** `<ResearchProgress>` polls `GET /v1/research/:id` every **2 seconds** for the first 30 seconds, every **5 seconds** until 2 minutes, and every **10 seconds** after that while the session is active. Polling stops at terminal status and refetches when the page regains visibility. A neutral delay toast appears after two seconds while submission or session loading remains pending, without assuming a cold start or hiding named-stage progress. Follow-up chat uses `POST /v1/research/:id/messages/stream` (Express SSE with `ResearchStreamEventSchema` `delta` / `done` / `error` frames) via `streamResearchFollowUp()` and `ResearchChat`.

---

## 8. Environment Variables

| Variable                              | App          | Purpose                                                       |
| :------------------------------------ | :----------- | :------------------------------------------------------------ |
| `MONGODB_URI`                         | `api`        | MongoDB Atlas connection string                               |
| `BETTER_AUTH_SECRET`                  | `api`        | 32+ char secret (`openssl rand -base64 32`)                   |
| `BETTER_AUTH_URL`                     | `api`        | Public **web** origin (cookies & verification links)          |
| `WEB_ORIGIN`                          | `api`        | Allowed CORS / `trustedOrigins`                               |
| `API_URL`                             | `web`        | Backend URL for `api-server.ts` and `next.config.ts` rewrites |
| `INTERNAL_JOB_SECRET`                 | `api`        | Shared secret for `/internal/*`                               |
| `GEMINI_API_KEY`                      | `api`        | Primary LLM & embeddings                                      |
| `BREVO_API_KEY` (or `RESEND_API_KEY`) | `api`        | Transactional email (production)                              |
| `SEARCH_PROVIDER`                     | `api`        | Active `SearchPort` enum (`TAVILY` default)                   |
| `TAVILY_API_KEY`                      | `api`        | Web discovery search                                          |
| `SENTRY_DSN`                          | `api`, `web` | Error tracking                                                |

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
