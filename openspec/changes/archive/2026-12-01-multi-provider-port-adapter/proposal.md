# Proposal

## Why

BuyWise needs two swappable external capability families — LLM generation (Gemini → Groq/OpenRouter fallback) and web search (Tavily, with future Serper/Brave) — but the current `LlmRouterService` is hardcoded to concrete `GeminiProvider` and `OpenAiCompatibleProvider` classes, and no `SearchPort` exists yet. As providers are added or swapped, every change forces edits inside `domain/` or the router, violates the Dependency Inversion Principle, and creates the edge cases identified from research: provider-specific exceptions leaking into domain code, embeddings falling back to incompatible vector spaces, silent fallback masking, and markdown fence / schema drift crashing Zod downstream. This change establishes a durable Port + Adapter + Factory pattern for all current and future external capability providers in `apps/api`.

## What Changes

- **BREAKING** — `LlmRouterService` constructor no longer injects concrete `GeminiProvider` / `OpenAiCompatibleProvider` directly; it injects via `LLM_PRIMARY_PORT` and `LLM_FALLBACK_PORT` Symbol tokens typed to the `LlmPort` interface.
- Add `stripMarkdownFences(raw: string): string` to `llm.port.ts / llm.helpers.ts` — applied inside every provider's `generate()` before `JSON.parse`, hardening against fallback providers that return ` ```json ``` ` wrappers.
- Add `retryAfterMs?: number` field to `AiRateLimitError / AiProviderError` — extracted from `Retry-After` response header so `LlmRouterService.withRetry()` uses the provider-declared wait instead of blind exponential backoff.
- Add structured fallback telemetry: when a primary provider is bypassed, `LlmRouterService` MUST emit a structured warning log with `{ provider, reason, latencyMs, fallbackUsed: true }` via `ConsoleLogger`.
- Harden embeddings: `LlmRouterService.embed()` MUST NOT fall back to any other provider's embedding model — on primary failure it throws `EmbeddingUnavailableError`, and callers degrade to MongoDB text search.
- Introduce `SearchPort` (`SEARCH_PORT` Symbol token) in `apps/api/src/modules/ingestion/search/` with `TavilySearchProvider` as the first adapter, wired via `useFactory` from `SEARCH_PROVIDER` env enum.
- Normalized domain errors for search: `SearchRateLimitError`, `SearchUnavailableError`, `SearchAuthError` — vendor HTTP/SDK errors must never leak outside `providers/`.
- Add `SEARCH_PROVIDER` to `env.ts` Zod schema (enum: `"TAVILY"`, default `"TAVILY"`) and `@buywise/dtos` enums.
- Update `docs/ARCHITECTURE.md` (Sections 6, 7, 8), `AGENTS.md` (§3 Architectural Guardrails & §5 Coding Standards), and `PLAN.md` (Phase 1 & Phase 3) to document the Port + Adapter + Factory pattern, Symbol-token injection, provider leaf-node rule, Zod-at-boundary, normalized domain errors, embedding no-fallback rule, and markdown fence stripping consistently with zero legacy/concrete-provider patterns.

## Capabilities

### New Capabilities

- `ingestion/web-search-provider`: Swappable web search port (`SearchPort`) with `TavilySearchProvider` adapter, normalized domain errors, and factory-based wiring via `SEARCH_PROVIDER` env enum. Covers all current and future search provider adapters.

### Modified Capabilities

- `ai-provider-and-gating`: Existing requirements are extended with: (1) providers injected via typed Symbol tokens (not concrete classes); (2) `stripMarkdownFences` applied before validation; (3) `retryAfterMs` in `AiRateLimitError / AiProviderError`; (4) structured fallback telemetry logged on every bypass; (5) embedding fallback explicitly forbidden — `EmbeddingUnavailableError` thrown instead.

## Impact

- `apps/api/src/modules/ai/llm/` — updated `llm.port.ts / llm.helpers.ts`, `llm.router.ts`, `ai.module.ts`
- `apps/api/src/modules/ai/__tests__/llm-router.service.spec.ts` — updated to inject via tokens and cover fence-stripping and `retryAfterMs` scenarios
- `apps/api/src/modules/ingestion/search/` — new directory with `search.port.ts`, `search.errors.ts`, `search.factory.ts`, `providers/tavily.provider.ts`, `providers/tavily.schemas.ts`
- `apps/api/src/infra/env.ts` — adds `SEARCH_PROVIDER` enum field
- `packages/dtos/src/enums.ts` — adds `SearchProvider` enum
- `docs/ARCHITECTURE.md`, `AGENTS.md`, `PLAN.md` — updated with unified multi-provider Port + Adapter + Factory conventions
- `.env.example` — adds `SEARCH_PROVIDER`
- No changes to `apps/web`, `packages/ui`, `packages/dtos` DTO types, or any database schema
