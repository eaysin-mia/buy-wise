# BuyWise — Agent Rules and Development Guide (`AGENTS.md`)

This file is the single source of truth for AI coding agents working in this repository. Follow all rules, boundaries, and conventions strictly.

---

## 1. Quick Orientation & Progressive Disclosure

Do not load all documentation at once. Consult dedicated files only when working within their specific domain:

- **Product & Feature Requirements:** Read [`docs/PRD.md`](file:///home/eaysin/workspace/buy-wise/docs/PRD.md)
- **Architecture, Services & Boundaries:** Read [`docs/ARCHITECTURE.md`](file:///home/eaysin/workspace/buy-wise/docs/ARCHITECTURE.md)
- **Database Collections & Indexes:** Read [`docs/DATA_MODEL.md`](file:///home/eaysin/workspace/buy-wise/docs/DATA_MODEL.md)
- **REST Endpoints & API Contracts:** Read [`docs/API_SPEC.md`](file:///home/eaysin/workspace/buy-wise/docs/API_SPEC.md)
- **Design System & UI Components:** Read [`docs/DESIGN.md`](file:///home/eaysin/workspace/buy-wise/docs/DESIGN.md)
- **Implementation Roadmap & Tasks:** Read [`PLAN.md`](file:///home/eaysin/workspace/buy-wise/PLAN.md)

---

## 2. Tech Stack & Versions

- **Monorepo:** Turborepo `2.11+` with `pnpm` workspaces · Node.js `22.12+`
- **Frontend (`apps/web`):** Next.js `16.4.x` (App Router), React `19`, Tailwind CSS `v4.3.x`, `@workspace/ui` (`packages/ui`, shadcn/ui `base-nova` / Base UI)
- **Backend (`apps/api`):** NestJS `12.6.x` (ESM, Express), Mongoose `9.13.x` (`mongodb` `7.9.x`, `QueryFilter<XDocument>` & `Model<XDocument>`), Vitest, oxlint
- **Database:** MongoDB `8.0` (Atlas Free M0 replica set). No Redis, no BullMQ. Standard collection for `priceObservation` (TTL index, Atlas M0 safe).
- **Authentication:** Better Auth `1.7.29` with `@better-auth/mongo-adapter` (`admin` + `anonymous` plugins). Native `toNodeHandler(auth)` mount in NestJS — do **not** use `@thallesp/nestjs-better-auth`.
- **Validation & Schemas:** Zod + `z.infer` in `packages/dtos` (`@buywise/dtos`, subpath exports). Never `class-validator`.
- **Database ODM:** Mongoose schemas in `apps/api/src/modules/<module>/repositories/`
- **LLM / AI:** Gemini API (free tier primary) with exponential backoff and OpenAI-compatible fallback (Groq / OpenRouter)

---

## 3. Repository Layout & Boundaries

```
buy-wise/
├─ apps/
│  ├─ web/                 # Next.js 16 App Router (app/, features/, components/, hooks/, lib/, utils/, constants/, proxy.ts)
│  └─ api/                 # NestJS 12 (modules/<module>/{application,domain,repositories}, infra/, system/, seed/)
├─ packages/
│  ├─ dtos/                # @buywise/dtos: Zod schemas, inferred DTO types, enums, error codes (compiled package)
│  ├─ ui/                  # @workspace/ui: shadcn/ui (base-nova / Base UI), ReUI, Better Auth UI, globals.css theme tokens
│  └─ typescript-config/   # @buywise/typescript-config: shared tsconfig bases
├─ docs/                   # Blueprint specifications (PRD, ARCHITECTURE, DATA_MODEL, API_SPEC, DESIGN)
├─ AGENTS.md               # Universal agent rules (this file)
├─ PLAN.md                 # Phased build checklist
├─ README.md               # Human developer onboarding
└─ .env.example            # Environment variable specifications
```

### Architectural Guardrails

1. **Acyclic Monorepo DAG:** `packages/*` (`@buywise/dtos`, `@workspace/ui`, `@workspace/typescript-config`, `@workspace/eslint-config`, `@workspace/vitest-config`) are leaf packages; `apps/api` and `apps/web` may import `packages/*` but **never** each other. `packages/dtos` must never import `apps/*`, Mongoose/MongoDB, `ObjectId`, NestJS, Next.js, React, or `@workspace/ui`. `packages/ui` must never import `apps/*`, `@buywise/dtos`, `next/*`, Mongoose, or NestJS. Never create circular imports between NestJS modules or `forwardRef()`.
2. **DTOs First & Type Placement Rule:** Define all shared wire contracts (HTTP requests/responses, query/path params, cursor pagination, error codes, AI prompt I/O contracts, parsed page offers, shared domain enums, and primitives) in `packages/dtos` (`@buywise/dtos` root for shared primitives/enums/money/cursor pagination/error codes; explicit subpath `@buywise/dtos/<subpath>` for feature DTOs, with `modules/ingestion` consuming `@buywise/dtos/sources`). Backend-internal interfaces (`TransactionContext`, `LlmPort`, `SearchPort`) belong in `apps/api/src/{infra,modules/<m>}/`; Mongoose types (`Model`, `ClientSession`, `ObjectId`) stay confined to `repositories/`. Frontend UI prop/local state types live beside components (`packages/ui/src/`, `apps/web/components/`, `apps/web/features/<m>/`); never create duplicate API/pagination/error interfaces in `apps/web/types/`.
3. **Strict 4-Layer Architecture in `apps/api` (`controller → application/ → pure domain/ + private repositories/`):**
   - `*.controller.ts`: Thin HTTP adapter (`@Auth`/role/rate-limit decorators, `StandardSchemaValidationPipe` with `@Body({ schema })` / `@Query({ schema })` / `@Param(..., { schema })`, static routes declared before `:id`, explicit `@HttpCode()`, calls own `application/` only). Zero business rules, DB calls, or `TransactionService`.
   - `application/*.service.ts` & `*.use-case.ts`: `@Injectable()` workflow orchestration combining `repositories/`, pure `domain/`, other modules' exported `application/` facades, external Ports, and `TransactionService.withTransaction((tx) => ...)` using opaque `TransactionContext` (never `await` external HTTP/LLM calls inside transactions, never nest transactions). Cohesive modules (`admin`, `ai`, `evidence`, `ingestion`, `listings`, `prices`) use `application/<module>.service.ts`; multi-workflow modules split cleanly (`catalog`: `CatalogService` + `MergeCatalogUseCase`; `matching`: `EntityMatchingService` + `IngestUrlUseCase` + `ResolveProductUseCase` + `RefreshProductUseCase`).
   - `domain/`: 100% pure TypeScript (`*.rules.ts`, `*.normalizers.ts`, `*.parser.ts`, `*.errors.ts`, `price-analytics.ts`, `spec-resolver.ts`, `AppDomainError` subclasses with `AppErrorKind`). Zero `@nestjs/*`, `mongoose`, `express`, `fetch`, `TransactionService`, `SafeFetcher`, `RateLimitService`, or `repositories/` imports.
   - `repositories/`: Module-private Mongoose `*.schema.ts`, `*.repository.ts` (atomic owner-scoped queries, catch `11000`, unwrap `TransactionContext` via `TransactionService.unwrapSession(tx)`), and `*.mapper.ts` so `ObjectId` and `Date` never leak outside `repositories/`. Never export `*Repository` from any `@Module`.
   - **External Capability Providers (Port + Adapter + Factory):** Keep swappable vendor integrations (`LlmPort`, `SearchPort`) inside the owning `apps/api/src/modules/<module>/` directory—never create separate `packages/*` for single-app providers and never create 1-to-1 Repository Port interfaces for internal Mongo collections. Inject ports via Symbol tokens (`LLM_PRIMARY_PORT`, `LLM_FALLBACK_PORT`, `SEARCH_PORT`), never concrete provider classes in `application/` or `domain/`. Wire active providers at the module composition root (`useExisting` / `useFactory` with an exhaustive `never`-checked `switch` on the env enum).
4. **Infra Lifecycle & Seeding (`apps/api/src/{infra,system,seed}`):**
   - Share **one** Mongoose `MongoClient` pool across Mongoose and Better Auth (`getConnectionToken()` -> `connection.getClient()`).
   - Attach `requestIdMiddleware` (`x-request-id`), Helmet, CORS (`WEB_ORIGIN`), `toNodeHandler(auth)` + `express.json({ limit: '1mb' })`, `StandardSchemaValidationPipe`, timeouts, and `enableShutdownHooks()` inside `configureApp(app, opts)` used identically by `main.ts` and tests.
   - `system/` (`HealthController`, `InternalJobsController`) injects only exported `application/` services/use-cases (`JobQueueService`, `ListingsService`, `RefreshProductUseCase`)—zero repository imports. CLI `seed/seed.runner.ts` uses an isolated local `SeedModule` (no `ObserveModule`/HTTP controllers) calling `CatalogService`.
5. **No Autonomous Multi-Agent Sprawl & Mandatory Evidence Gate:** AI uses four deterministic prompt pipelines (`query-parser`, `review-analyzer`, `alternative-engine`, `research-synthesizer`) plus one grounded conversational follow-up handler. Never output hallucinated or unverified numbers: prices, counts, and specs must be injected by code from verified DB records, and any claim lacking a valid `evidenceId` must be marked `support: UNVERIFIED`.

---

## 4. Standard Commands

Run all commands from the repository root using `pnpm`:

```bash
pnpm dev            # Start all apps in watch mode
pnpm build          # Build all apps and packages
pnpm lint           # Run lint across workspace
pnpm typecheck      # Run typecheck across all workspaces
pnpm test           # Run unit and integration tests (Vitest)
```

---

## 5. Coding Standards & Conventions

### TypeScript & Style

- Strict TypeScript enabled (`strict: true`, `noUncheckedIndexedAccess: true`). No `any` types, unsafe `as` casts, `@ts-ignore`, `@ts-expect-error`, `eslint-disable`, or non-null `!` assertions (except Mongoose `@Prop` class fields under `strictPropertyInitialization: false`).
- Validate all external boundaries (env vars, HTTP bodies/queries/responses, LLM JSON outputs) at runtime with Zod.
- Never read `process.env` outside `apps/api/src/infra/env.ts` or `apps/web/lib/env.ts` (and `next.config.ts`). Use `ConfigService<ApiEnv, true>` / `API_ENV` in `apps/api` and `env` in `apps/web`.
- ESM syntax throughout (`.js` extensions on imports in `packages/dtos` and `apps/api`; use `#infra/*` and `#modules/*` subpath aliases in `apps/api` instead of deep `../../../` paths, and avoid `index.ts` barrel files inside `apps/api/src/modules/*`).
- **NestJS DI & Tests (`apps/api`):** Never use `import type` for an injected class/service (erases DI metadata — use value imports for DI and `import type` only for DTO/HTTP interfaces). Never use `Scope.REQUEST` (use `@Session()`), never add `@Global()` to modules (import `InfraModule` explicitly), and wire `APP_GUARD`/`APP_FILTER` with `useExisting`. Use `Symbol` tokens only for interfaces/factories (`LlmPort`, `SearchPort`, `AUTH_INSTANCE`), and inject single-implementation `@Injectable()` classes directly. Put all module unit tests in one `modules/<module>/__tests__/*.spec.ts` folder at the module root (never nested inside sub-folders).
- Keep pure business logic inside `domain/`, workflow & transaction orchestration inside `application/`, and Mongoose persistence inside module-private `repositories/` — never in controllers or route handlers.
- Keep it lean: no speculative folders, empty directories, abstract base repositories, or in-process event buses unless required.

### DTO Lifecycle & Frontend Data Fetching

- **Single source of truth (`packages/dtos`):** Explicit compiled-package `"exports"` (`"types": "./src/*.ts"`, `"default": "./dist/*.js"`, never `"./*"`; `turbo.json` runs `typecheck` after `^build`). Define all enums/codes with `z.enum([...])` + `z.infer` (exporting both `*Schema` and type). Reuse shared root primitives (`CountryCodeSchema`, `CurrencyCodeSchema`, `MoneySchema`, `CursorPaginationQuerySchema`) rather than inline `z.string().length(...)`. Cap externally/LLM-supplied arrays (e.g., `.max(20)`) and export `z.infer` types for all reusable sub-schemas. Module subpath map: `modules/ingestion` uses `@buywise/dtos/sources`; all other backend modules map 1-to-1 (`catalog`, `matching`, `listings`, `prices`, `evidence`, `ai`, `admin`, `auth`). Note: `AuthSessionSchema` (`@buywise/dtos/auth`) accepts `z.union([z.string(), z.date()])` for `expiresAt`/`banExpires` because server-side `AuthGuard` validates Better Auth `Date` values in-process while `apps/web` receives JSON ISO strings.
- **No parallel plain TS interfaces in `apps/web`:** Never declare unvalidated API/pagination/error interfaces in `apps/web/types/` — derive everything from `@buywise/dtos`.
- **Transport layer (`apps/web/features/*/lib/api.ts`):** Pure async functions (no React) typed with `@buywise/dtos` DTOs, calling `API_ROUTES.*` through `apiClient` / `apiServer` with Zod response parsing.
- **React Query layer (`apps/web/features/*/hooks/{queries,mutations}.ts`):** Use key factories (`*Keys`) and `queryOptions()`, type only mutation variables, and rely on TanStack Query v5 type inference from `lib/api.ts` (never add manual `useQuery<T>` or `useMutation<T>` generics).
- **Shared UI (`packages/ui`):** Base UI (`base-nova`) primitives (`render` triggers, `FieldGroup`+`Field`, semantic theme tokens, `gap-*`/`size-*`). Pure presentational leaf package — never import `next/*`, `apps/*`, `@buywise/dtos`, or backend APIs.

### Full-App File Responsibility & Strict Import Matrix

| Layer / Package | Responsibility | Strictly FORBIDDEN Imports / Patterns |
| :--- | :--- | :--- |
| **`packages/dtos/src/`** | Root (`index`, `primitives`, `enums`, `error-codes`, `money.dto`, `pagination.dto`) + explicit `<subpath>` domain Zod schemas & `*Dto` types (`@buywise/dtos/sources` serves `modules/ingestion`; `@buywise/dtos/catalog` owns `/v1/products/*` resolution/refresh DTOs). | `@buywise/dtos` self-import, `*` wildcard exports, cross-subpath `export ... from '../...'` re-exports, `@nestjs/*`, `mongoose`, `mongodb`, `next/*`, `react`, `@workspace/ui`, `apps/*`, `node:fs`/`process.env` |
| **`packages/ui/src/`** | Base UI / shadcn / ReUI / Better Auth UI components, `cn()`, `globals.css` theme tokens. | `apps/*`, `@buywise/dtos`, `next/*`, `mongoose`, `@nestjs/*`, raw `fetch('/v1/...')` |
| **`apps/web/{app,components,hooks,proxy.ts}`** | Thin App Router pages, composed domain UI, reusable client hooks, optimistic cookie/`x-request-id` edge proxy. | Raw `/v1/...` or `/api/...` route literals (use `API_ROUTES`/`APP_ROUTES`), `mongoose`, `@nestjs/*`, `process.env` (except `lib/env.ts` & `next.config.ts`) |
| **`apps/web/features/<m>/{lib,hooks}`** | `lib/api.ts` (Zod-parsed fetchers), `hooks/{queries,mutations}.ts` (TanStack Query v5 inference), pure `utils/`. | `apps/api/*`, hand-written API interfaces (`apps/web/types/`), manual `useQuery<T>`/`useMutation<T>` generics |
| **`apps/api` `domain/`** | Pure rules, normalizers, parsers, `AppDomainError` subclasses (`AppErrorKind`). | `@nestjs/*`, `mongoose`, `express`, `fetch`, `TransactionService`, `SafeFetcher`, `RateLimitService`, `repositories/*`, `application/*` |
| **`apps/api` `application/`** | `@Injectable()` services/use-cases, `tx.withTransaction()`, exported cross-module `application/` calls, Port calls. | `mongoose` (`ClientSession`, `Types`, `Model`), `express`, `HttpException`/`HttpStatus`, another module's `repositories/*`, circular imports/`forwardRef()` |
| **`apps/api` `repositories/`** | Mongoose `*.schema.ts`, atomic owner-scoped `*.repository.ts`, `*.mapper.ts`, `TransactionService.unwrapSession(tx)`. | `application/*`, `*.controller.ts`, `express`, another module's `repositories/*`, leaking `ObjectId`/`Date`/`Document` |
| **`apps/api` `*.controller.ts`** | Thin HTTP routes, decorators, `StandardSchemaValidationPipe`, static routes before `:id`, explicit `@HttpCode()`. | `domain/*`, `repositories/*`, `mongoose`, `TransactionService`, another module's services/repos |
| **`apps/api` `infra/` & `{system,seed}`** | Leaf infrastructure (`AUTH_INSTANCE` on shared `MongoClient`, `requestIdMiddleware`, `configureApp()`), `system/` calling `application/` only, isolated `SeedModule`. | `infra/` importing `modules/*`; `system/` or `seed/` importing `repositories/*`; `process.env` outside `infra/env.ts` |

### Routing — Single Source of Truth

- **`apps/web/constants/api-routes.ts`** — all backend API endpoint paths. Import here; never hardcode raw strings.
- **`apps/web/constants/app-routes.ts`** — all Next.js frontend routes and dynamic builders. Import here; never hardcode in `<Link>`, `redirect()`, `proxy.ts`, or hooks.

### Database Rules

- Never create or mutate Better Auth collections manually; Better Auth's Mongo adapter auto-manages its own indexes on boot.
- All monetary values: integer **minor units** + ISO 4217 currency code (`amountMinor: 15000, currency: "BDT"`). Never store raw floats.
- Every product has at least one default `productVariant`. Listings and prices always reference a variant.
- `ObjectId` and `Date` must never leak outside `repositories/*.mapper.ts`.

### Security Rules

- **CORS:** Set `WEB_ORIGIN` env var; configure `app.enableCors({ origin: WEB_ORIGIN, credentials: true })` in `main.ts`.
- **SSRF:** All outbound requests to external/user-supplied/search URLs go through `SafeFetcher` (`apps/api/src/infra/safe-fetcher.service.ts`) — domain allowlist, private IP blocklist, response-size cap, `AbortController` timeout. `SafeFetcher` is provided and exported by `InfraModule`; import `InfraModule` in any module that injects `SafeFetcher` or other infra services. Direct `fetch()` with `AbortController` is acceptable only for fixed authenticated vendor endpoints (Gemini API, Groq, Brevo) where the URL is a compile-time constant.
- **Prompt Injection:** External text (`review.excerpt`, `listing.title`, `evidence.claim`) is untrusted data. Pass only as quoted JSON/data blocks — never concatenate into system prompts. Validate all LLM output with Zod.
- **Idempotency:** `POST /v1/research`, `POST /v1/me/alerts`, `POST /v1/me/saved` require `Idempotency-Key` header. Store `idempotencyKey` on the target collection (unique partial index `{ createdAt > now-24h }`) and return the cached original response on duplicate within 24 hours.
- **Internal routes:** `POST /internal/jobs/*` require `x-internal-secret: INTERNAL_JOB_SECRET` header. Never expose via web proxy rewrites.
- **WEB_PUSH** is deferred to Phase 3. Phase 2 supports `EMAIL` and `IN_APP` only. Alert dispatch must intersect `priceAlert.channels` with `userPreference.notifications`.

### Ingestion & AI

- All outbound requests to external/user-supplied/search URLs go through `SafeFetcher` (injected from `InfraModule`, lives in `apps/api/src/infra/`).
- External text is untrusted — sanitize and quote before LLM prompts.
- Never send PII in LLM prompts.
- **Provider Adapter Rules:**
  - **Leaf nodes only:** Provider adapters may inject `ConfigService` and `SafeFetcher` only — **never** `domain/` services or `repositories/`.
  - **Zod at the boundary:** Parse raw vendor HTTP/SDK payloads with a vendor-specific Zod schema inside the adapter before mapping to normalized domain types. Strip markdown fences before `JSON.parse` in LLM adapters.
  - **Normalized domain errors:** Catch all vendor HTTP/SDK errors inside the adapter and throw typed `AppDomainError` subclasses (`AiProviderUnavailableError`, `AiProviderError`, `SearchRateLimitError`, `SearchUnavailableError`, `SearchAuthError`, `EmbeddingUnavailableError`) whose `*.errors.ts` / `search.errors.ts` constructors bind `ErrorCode.*` and `AppErrorKind.*` constants. Never pass raw error kind/code string literals inside providers, services, or controllers, and never leak vendor errors or HTTP status codes to `domain/` or `application/`.
  - **Resilience & embeddings:** Parse `Retry-After` headers into `retryAfterMs` on `429` responses, emit structured `warn` telemetry on primary LLM bypasses, and **never cross-fallback embeddings** across different models/providers (throw `EmbeddingUnavailableError` and degrade to text search).

---

## 6. Definition of Done (DoD) for Any Task

Before marking any task as complete in `PLAN.md`:

1. Code passes `pnpm typecheck` with zero errors.
2. Code passes `pnpm lint` and formatting.
3. Unit/integration tests pass for new logic.
4. Boundaries across `dtos`, `ui`, `api` (`controller`/`application`/`domain`/`repositories`/`infra`), and `web` (`app`/`features`/`components`/`utils`/`constants`) are respected and pass `architecture-boundaries.spec.ts`.
5. `constants/api-routes.ts` and `constants/app-routes.ts` are updated for any new routes.
6. Corresponding checkbox updated in [`PLAN.md`](file:///home/eaysin/workspace/buy-wise/PLAN.md).
