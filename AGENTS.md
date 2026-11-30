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
- **Backend (`apps/api`):** NestJS `12.6.x` (ESM, Express), Mongoose, Vitest, oxlint
- **Database:** MongoDB `8.0` (Atlas Free M0 replica set). No Redis, no BullMQ. Standard collection for `priceObservation` (TTL index, Atlas M0 safe).
- **Authentication:** Better Auth `1.7.28` with `@better-auth/mongo-adapter` (`admin` + `anonymous` plugins). Native `toNodeHandler(auth)` mount in NestJS — do **not** use `@thallesp/nestjs-better-auth`.
- **Validation & Schemas:** Zod + `z.infer` in `packages/dtos` (`@buywise/dtos`, subpath exports). Never `class-validator`.
- **Database ODM:** Mongoose schemas in `apps/api/src/modules/<module>/repositories/`
- **LLM / AI:** Gemini API (free tier primary) with exponential backoff and OpenAI-compatible fallback (Groq / OpenRouter)

---

## 3. Repository Layout & Boundaries

```
buy-wise/
├─ apps/
│  ├─ web/                 # Next.js 16 App Router (app/, features/, components/, hooks/, lib/, utils/, constants/)
│  └─ api/                 # NestJS 12 (modules/<module>/{domain,repositories}, infra/, system/, seed/)
├─ packages/
│  ├─ dtos/                # @buywise/dtos: Zod schemas, inferred DTO types, enums, error codes
│  ├─ ui/                  # @workspace/ui: shadcn/ui (base-nova / Base UI), ReUI, Better Auth UI, globals.css theme tokens
│  └─ typescript-config/   # @buywise/typescript-config: shared tsconfig bases
├─ docs/                   # Blueprint specifications (PRD, ARCHITECTURE, DATA_MODEL, API_SPEC, DESIGN)
├─ AGENTS.md               # Universal agent rules (this file)
├─ PLAN.md                 # Phased build checklist
├─ README.md               # Human developer onboarding
└─ .env.example            # Environment variable specifications
```

### Architectural Guardrails

1. **No Circular Dependencies:** `apps/*` may depend on `packages/*`. `packages/*` must **never** depend on `apps/*`, Mongoose/MongoDB, `ObjectId`, NestJS, or Next.js. Never create circular imports between NestJS modules.
2. **DTOs First:** Always define Zod schemas, inferred DTO types, enums, and error codes in `packages/dtos` (`@buywise/dtos/<module>`) before building API endpoints or UI components.
3. **Strict Layering in `apps/api`:**
   - `*.controller.ts`: Thin HTTP transport (guards, `StandardSchemaValidationPipe` with `@Body({ schema })` / `@Query({ schema })`, `@HttpCode()`, calls `domain/`). Zero business logic or DB calls.
   - `domain/*.domain.ts`: Pure business rules, state checks, permissions, and short `withTransaction()` orchestration (never `await` external HTTP/LLM calls inside transactions). Never import HTTP `req`/`res` or Next.js.
   - `repositories/`: Owns Mongoose `*.schema.ts`, `*.repository.ts` (atomic owner-scoped queries, catch `11000`, `ClientSession` support), and `*.mapper.ts` so `ObjectId` and `Date` never leak outside `repositories/`.
   - **External Capability Providers (Port + Adapter + Factory):** Keep swappable vendor integrations (e.g., `LlmPort`, `SearchPort`) inside the owning `apps/api/src/modules/<module>/` directory—never create separate `packages/*` for single-app providers. Inject ports via Symbol tokens (`LLM_PRIMARY_PORT`, `LLM_FALLBACK_PORT`, `SEARCH_PORT`), never concrete provider classes in `domain/` or routers. Wire active providers at the module composition root (`useExisting` / `useFactory` with an exhaustive `never`-checked `switch` on the env enum).
4. **No Autonomous Multi-Agent Sprawl:** AI is structured as four deterministic prompt pipelines (`query-ai`, `review-analyzer`, `alternative-engine`, `research-synthesizer`) plus one conversational agent grounded in evidence.
5. **Evidence Gate (Mandatory):** Never output hallucinated or unverified numbers. Prices, counts, and specifications must be injected by code from verified database records. Any LLM prose statement lacking an `evidenceId` must be marked as `support: UNVERIFIED`.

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
- **NestJS DI & Tests (`apps/api`):** Never use `import type` for an injected class/service (erases DI metadata). Never add `@Global()` to modules (import `InfraModule` explicitly). Use `Symbol` tokens only for interfaces/factories (`LlmPort`, `SearchPort`, `AUTH_INSTANCE`), and inject single-implementation `@Injectable()` classes directly. Put all module unit tests in one `modules/<module>/__tests__/*.spec.ts` folder at the module root (never nested inside sub-folders).
- Keep business logic inside `domain/*.domain.ts` and persistence inside `repositories/*.repository.ts` — never in controllers or route handlers.
- Keep it lean: no speculative folders, empty directories, abstract base repositories, or in-process event buses unless required.

### DTO Lifecycle & Frontend Data Fetching

- **Single source of truth (`packages/dtos`):** Define all enums/codes with `z.enum([...])` + `z.infer` (exporting both `*Schema` and type). Reuse shared normalized primitives (`CountryCodeSchema`, `CurrencyCodeSchema`, `MoneySchema`, `PaginationQuerySchema`) rather than inline `z.string().length(...)`. Cap externally/LLM-supplied arrays (e.g., `.max(20)`) and export `z.infer` types for all reusable sub-schemas.
- **No parallel plain TS interfaces in `apps/web`:** Never declare unvalidated API/pagination/error interfaces in `apps/web/types/` — derive everything from `@buywise/dtos`.
- **Transport layer (`apps/web/features/*/lib/api.ts`):** Type request inputs with `@buywise/dtos` DTOs (never ad-hoc object literals), pass `API_ROUTES.*`, and parse responses with `apiClient` / `apiServer` + a Zod schema.
- **React Query layer (`apps/web/features/*/hooks/{queries,mutations}.ts`):** Use key factories (`*Keys`) and `queryOptions()`, type only mutation variables, and rely on TanStack Query v5 type inference from `lib/api.ts` (never add manual `useQuery<T>` or `useMutation<T>` generics).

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
  - **Normalized domain errors:** Catch all vendor HTTP/SDK errors inside the adapter and translate them into typed `DomainError` subclasses (`SearchRateLimitError`, `SearchUnavailableError`, `SearchAuthError`, `EmbeddingUnavailableError`). Never leak vendor errors or HTTP status codes to `domain/`.
  - **Resilience & embeddings:** Parse `Retry-After` headers into `retryAfterMs` on `429` responses, emit structured `warn` telemetry on primary LLM bypasses, and **never cross-fallback embeddings** across different models/providers (throw `EmbeddingUnavailableError` and degrade to text search).

---

## 6. Definition of Done (DoD) for Any Task

Before marking any task as complete in `PLAN.md`:

1. Code passes `pnpm typecheck` with zero errors.
2. Code passes `pnpm lint` and formatting.
3. Unit/integration tests pass for new logic.
4. Boundaries between `dtos`, `api` (`controller`/`domain`/`repositories`), `web` (`app`/`features`/`components`/`utils`), and `infra` are respected.
5. `constants/api-routes.ts` and `constants/app-routes.ts` are updated for any new routes.
6. Corresponding checkbox updated in [`PLAN.md`](file:///home/eaysin/workspace/buy-wise/PLAN.md).
