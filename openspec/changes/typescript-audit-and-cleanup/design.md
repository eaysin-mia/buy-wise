# Design: TypeScript End-to-End Audit, Cleanup & Architectural Hardening

## Context

See [proposal.md](./proposal.md) for motivation and [specs/](./specs/) for behavioral requirements. All shared DTOs live in `packages/dtos` (`@buywise/dtos`), backend NestJS code runs in ESM under `apps/api`, and frontend Next.js 16 code runs under `apps/web`. Strict TypeScript (`strict: true`, `noUncheckedIndexedAccess: true`) and `oxlint --type-aware` are already enforced.

## Goals / Non-Goals

**Goals:**
- Eliminate every TypeScript contract mismatch between `packages/dtos`, `apps/api`, and `apps/web`.
- Replace duplicated logic (LLM output parsing, evidence ID filtering, web HTTP error parsing) with small, single-purpose helpers.
- Remove raw `process.env` reads and brittle manual env-mapping in `apps/api`.
- Remove unused legacy plain interfaces in `apps/web/types/index.ts`.

**Non-Goals:**
- Implementing Phase 1–2 feature modules (catalog, ingestion, price alerts, research session backend) or Phase 3+ Better Auth hooks (`onLinkAccount`, `afterDelete`, Brevo email).
- Refactoring `@workspace/ui` components.

## Decisions

### 1. `ErrorCodeSchema` + `ErrorCode` Dual Export in `packages/dtos`
- **Choice:** Define `ErrorCodeSchema = z.enum([...])` and derive `export const ErrorCode = ErrorCodeSchema.enum` + `export type ErrorCode = z.infer<typeof ErrorCodeSchema>`.
- **Rationale:** Preserves backward-compatible `ErrorCode.NOT_FOUND` dot-access across existing code while enabling `ErrorCodeSchema.safeParse()` at HTTP boundaries (`HttpExceptionFilter` and web `parseApiError`).
- **Alternative considered:** Keeping `as const` object and manually building `z.enum(Object.values(...))`, which requires a tuple cast in strict TypeScript. `ErrorCodeSchema.enum` is native Zod v4 and zero-cast.

### 2. Typed `API_ENV` Injection & `ObserveModule.forRootAsync` in `apps/api`
- **Choice:** Export an `API_ENV` Symbol token from `infra/env.ts` (or `infra.module.ts`) backed by `ConfigService<ApiEnv, true>` (or `validateEnv(process.env)` via NestJS `ConfigModule` factory), and convert `ObserveModule.forRoot` in `app.module.ts` to `ObserveModule.forRootAsync` injecting `ConfigService`. In `main.ts`, read both `PORT` and `WEB_ORIGIN` via `app.get(ConfigService<ApiEnv, true>)` and pass `WEB_ORIGIN` explicitly to `configureApp(app, webOrigin)` so `configure-app.ts` has no raw `process.env` fallback.
- **Rationale:** Removes the 14-field manual `readApiEnv()` boilerplate in `infra.module.ts` and guarantees `OBSERVE_APP_KEY` / `OBSERVE_APP_SECRET` / `PORT` are validated by `apiEnvSchema`.
- **Alternative considered:** Leaving `readApiEnv(config)` as-is. Rejected because adding any new env var to `apiEnvSchema` would silently fail to reach `AuthInstance` unless manually copied in `readApiEnv`.

### 3. Shared LLM Response Validation Helper & Generic Evidence Filter
- **Choice:** Add `parseAndValidateLlmJson<T>(rawText: string | null | undefined, schema: ZodType<T>, providerName: string): T` in `apps/api/src/modules/ai/providers/llm-provider.interface.ts` (or a sibling `llm-response.util.ts`) used by both `GeminiProvider` and `OpenAiCompatibleProvider`. In `AiDomain`, extract `filterItemsByEvidence<T extends { evidenceIds: string[] }>(items: T[], validEvidenceIds: ReadonlySet<string>): T[]`.
- **Rationale:** Removes identical 20-line JSON/Zod validation blocks across both providers and 4 identical `.map(...).filter(...)` chains in `AiDomain.analyzeReviews()`.
- **Alternative considered:** An abstract base class `BaseLlmProvider`. Rejected per `AGENTS.md` lean-code rule (prefer small pure helper functions over inheritance hierarchies).

### 4. Shared Web Error Parser & `CreateResearchMessageDto` Alignment
- **Choice:** Extract `parseApiErrorResponse(response: Response, fallbackPrefix: string): Promise<ApiError>` in `apps/web/lib/api-errors.ts` using `ErrorCodeSchema` and `ErrorCode.INTERNAL_ERROR` from `@buywise/dtos`, and call it from both `api-client.ts` and `api-server.ts`. Update `askResearchFollowUp(sessionId: string, input: CreateResearchMessageDto)` in `apps/web/features/research/lib/api.ts` and `useResearchFollowUp` in `apps/web/features/research/hooks/mutations.ts` to pass `CreateResearchMessageDto`. Remove `apps/web/types/index.ts`.
- **Rationale:** Fixes an immediate runtime payload bug (`{ question }` vs `{ content }`), guarantees consistent error codes, and eliminates dead legacy interfaces.

### 5. Status-to-`ErrorCode` Lookup Table in `HttpExceptionFilter`
- **Choice:** Replace the `if / else if` status chain in `apps/api/src/infra/http/http-exception.filter.ts` with a `Readonly<Record<number, ErrorCode>>` map (`STATUS_TO_ERROR_CODE`) and validate `parsed.data.code` with `ErrorCodeSchema.safeParse`.
- **Rationale:** Cleaner, O(1) table lookup, and ensures `code` is always typed as `ErrorCode` rather than `string`.

### 6. Shared `CountryCodeSchema` & `CurrencyCodeSchema` in `packages/dtos/src/enums.ts`
- **Choice:** Extract `CountryCodeSchema = z.string().trim().length(2).toUpperCase()` and `CurrencyCodeSchema = z.string().trim().length(3).toUpperCase()` in `packages/dtos/src/enums.ts` and reuse them across `money.dto.ts`, `query-parser.dto.ts`, `alternative-engine.dto.ts`, and `research.dto.ts`.
- **Rationale:** Eliminates duplicate inline string length constraints and guarantees consistent uppercase ISO normalization across all DTOs.

## Risks / Trade-offs

- **Removing `apps/web/types/index.ts`** → Any future code needing `PaginatedResult` will define a generic `createPaginatedResponseSchema<T>(itemSchema)` in `@buywise/dtos/pagination.dto.ts` (Zod-first), which is strictly better than an unvalidated TS interface.
- **Changing `askResearchFollowUp` signature** → Checked all callers in `apps/web`: `useResearchFollowUp` in `apps/web/features/research/hooks/mutations.ts` is the only caller, so updating both together is safe and atomic.
- **Aligning `typescript` and `@types/node` across workspace `package.json` files** → Must verify with `pnpm typecheck && pnpm lint && pnpm test` and `rm -rf apps/web/.next && pnpm build` after updating package versions.
