# Tasks

## 1. Shared Enums & Environment Configuration

- [x] 1.1 Add `SearchProviderSchema` (`z.enum(['TAVILY'])`) and `SearchProvider` type to `packages/dtos/src/enums.ts` and re-export from `packages/dtos/src/index.ts`; verify with `pnpm --filter @buywise/dtos build` and `pnpm typecheck`.
- [x] 1.2 Add `SEARCH_PROVIDER: SearchProviderSchema.default('TAVILY')` to `apiEnvSchema` in `apps/api/src/infra/env.ts` and document `SEARCH_PROVIDER=TAVILY` in `.env.example`; verify with `pnpm --filter @buywise/api typecheck`.

## 2. Harden LLM Provider & Router (`modules/ai`)

- [x] 2.1 Add `EmbeddingUnavailableError` to `apps/api/src/modules/ai/ai.errors.ts` extending `DomainError` (HTTP `503`), and add `LLM_PRIMARY_PORT` / `LLM_FALLBACK_PORT` Symbol tokens, `retryAfterMs?: number` on `AiRateLimitError / AiProviderError`, and `stripMarkdownFences(raw: string): string` inside `parseAndValidateLlmJson` in `apps/api/src/modules/ai/llm/llm.port.ts`; verify with unit tests covering fenced JSON, plain JSON, and invalid JSON.
- [x] 2.2 Update `GeminiProvider` and `OpenAiCompatibleProvider` to parse `Retry-After` header (integer seconds × 1000) into `AiRateLimitError / AiProviderError.retryAfterMs` on `429` responses; verify with unit tests mocking `429` with and without `Retry-After`.
- [x] 2.3 Refactor `LlmRouterService` to inject `@Inject(LLM_PRIMARY_PORT)` and `@Inject(LLM_FALLBACK_PORT)` typed as `LlmPort` (removing concrete class imports), use `retryAfterMs` in `withRetry()`, emit structured warn telemetry (`{ provider, reason, latencyMs, fallbackUsed: true }`) on every primary bypass, and throw `EmbeddingUnavailableError` in `embed()` without falling back; update `apps/api/src/modules/ai/ai.module.ts` to bind the tokens and `apps/api/src/modules/ai/__tests__/llm-router.service.spec.ts` to verify all behaviors.
- [x] 2.4 Update `AiDomain.ensureProductEmbedding()` in `apps/api/src/modules/ai/domain/ai.domain.ts` so callers can handle `EmbeddingUnavailableError` cleanly, and verify `pnpm --filter @buywise/api test` passes.

## 3. Swappable Web Search Port & Tavily Adapter (`modules/ingestion/search`)

- [x] 3.1 Create `apps/api/src/modules/ingestion/search/search.port.ts` (`SEARCH_PORT` Symbol, `SearchPort` interface, `SearchOptions`, `NormalizedSearchResult`) and `search.errors.ts` (`SearchRateLimitError`, `SearchUnavailableError`, `SearchAuthError` extending `DomainError`); verify with `pnpm --filter @buywise/api typecheck`.
- [x] 3.2 Create `apps/api/src/modules/ingestion/search/providers/tavily.schemas.ts` (Zod schema for raw Tavily response) and `tavily.provider.ts` (`TavilySearchProvider` implementing `SearchPort`, routing HTTP through `SafeFetcher`, validating responses with Zod, and translating 429/401/403/5xx/parse errors into normalized search domain errors); verify with unit tests mocking `SafeFetcher`.
- [x] 3.3 Create `apps/api/src/modules/ingestion/search/search.factory.ts` with an exhaustive `switch` on `SearchProvider` (`never` check) and wire `SEARCH_PORT` in `IngestionModule`; verify `pnpm --filter @buywise/api typecheck` and `pnpm --filter @buywise/api test` pass.

## 4. Documentation & Final Verification

- [x] 4.1 Update `docs/ARCHITECTURE.md` (Sections 6, 7, and 8) to document the `SearchPort` + `SEARCH_PORT` pattern, `SEARCH_PROVIDER` env var, Symbol-token injection for `LlmPort`, `stripMarkdownFences`, `Retry-After` handling, structured fallback telemetry, and the strict no-cross-provider-embedding rule; verify no conflicting or legacy concrete-provider patterns remain in `docs/ARCHITECTURE.md`.
- [x] 4.2 Update `AGENTS.md` (§3 Architectural Guardrails & §5 Coding Standards) to codify the **Multi-Provider Port + Adapter + Factory** pattern (Symbol tokens, `never`-exhaustive factory switch, Zod-at-boundary, normalized domain errors, providers as leaf nodes that never inject `domain/` or `repositories/`, and no cross-provider embedding fallback); verify `AGENTS.md` is consistent with `docs/ARCHITECTURE.md`.
- [x] 4.3 Update `PLAN.md` (Phase 1 `SearchPort` / `TavilySearchProvider` and Phase 3 `LlmPort` Symbol tokens / `EmbeddingUnavailableError`) so the implementation roadmap matches the hardened multi-provider design; verify no stale items remain.
- [x] 4.4 Run full workspace checks (`pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`) and confirm zero errors across all packages.
