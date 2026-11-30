# Design

## Context

See `proposal.md — Why` for motivation.

**Current state observed in codebase:**
- `LlmRouterService` injects `GeminiProvider` and `OpenAiCompatibleProvider` as concrete classes — domain tests must import and mock those concrete classes, violating DIP.
- `parseAndValidateLlmJson` in `llm.port.ts / llm.helpers.ts` does `JSON.parse(rawText)` directly — no markdown fence stripping. Fallback providers (Groq, OpenRouter) return ` ```json ... ``` ` wrappers on some models.
- `AiRateLimitError / AiProviderError` has no `retryAfterMs` — `withRetry()` always uses blind exponential backoff even when a `Retry-After` header is available.
- `LlmRouterService` logs a plain `warn` string on fallback, not a structured object — cannot be parsed by log aggregators.
- `embed()` in `OpenAiCompatibleProvider` throws `NOT_IMPLEMENTED` with `AiRateLimitError / AiProviderError` — the router re-throws this, reaching callers as `502 Bad Gateway` rather than a typed `EmbeddingUnavailableError` they can handle gracefully.
- No `SearchPort` exists — `ingestion` module has no web search abstraction yet. Tavily key is in `env.ts` but no structured provider folder.

## Goals / Non-Goals

**Goals:**
- Decouple `LlmRouterService` from concrete provider classes via Symbol tokens
- Harden `parseAndValidateLlmJson` with fence stripping (backward-compatible with direct-JSON responses)
- Surface `Retry-After` as `retryAfterMs` in `AiRateLimitError / AiProviderError` and use it in `withRetry()`
- Add structured fallback telemetry log
- Make embedding-unavailable a first-class typed error with graceful degradation path
- Introduce `SearchPort` + `TavilySearchProvider` as the first adapter in `modules/ingestion/search/`
- Add `SEARCH_PROVIDER` to `env.ts` and `packages/dtos/src/enums.ts` with TypeScript-exhaustive factory switch

**Non-Goals:**
- Adding a second LLM provider beyond existing `GeminiProvider` / `OpenAiCompatibleProvider`
- Adding `SerperProvider` or `BraveSearchProvider` (new adapters, same pattern — zero design changes required)
- Changing `EvidenceGateService` logic
- Changes to `apps/web`, `packages/ui`, or any database schema
- Circuit breaker (in-memory cooldown) — deferred; structured telemetry gives visibility to add this later

## Decisions

### D1: Symbol tokens typed to `LlmPort` interface vs abstract class injection tokens

**Decision:** Use `const LLM_PRIMARY_PORT = Symbol('LLM_PRIMARY_PORT')` with `@Inject(LLM_PRIMARY_PORT)` and type annotation `private readonly primary: LlmPort`.

**Why:** NestJS ESM requires `@Inject(TOKEN)` for interface types (there is no runtime type to reflect). Using an abstract class as token requires the class to be imported by `ai.module.ts` and all test files — creating exactly the coupling we are removing. Symbol tokens keep `ai.module.ts` as the only file that knows about concrete classes.

**Alternative considered:** Abstract class token (`abstract class LlmPortToken`). Rejected — still couples test setups to the abstract class and requires every test to import it.

### D2: `stripMarkdownFences` in shared pipeline vs per-provider

**Decision:** Add `stripMarkdownFences(raw: string): string` to `llm.port.ts / llm.helpers.ts` and call it inside `parseAndValidateLlmJson` before `JSON.parse`. All providers use the same pipeline.

**Why:** Every provider can theoretically return fences, especially as models are swapped via `FALLBACK_LLM_MODEL`. Centralizing avoids forgetting the step in a future provider. The stripping regex is safe on responses that do not have fences (no-op).

**Regex:** `` /^```(?:json)?\s*\n?([\s\S]*?)\n?```\s*$/s `` — extracts the content group if matched, returns `raw` unchanged otherwise.

### D3: `SearchPort` folder inside `modules/ingestion/search/` vs `modules/ingestion/providers/`

**Decision:** `modules/ingestion/search/` — named after the capability, not the layer.

**Why:** `AGENTS.md` rule: keep `domain/` for business logic, `repositories/` for persistence. A web search port is a driven port (outbound integration), not a repository. Naming by capability (`search/`) makes the boundary self-documenting and consistent with how `ai/providers/` is named.

**Folder layout:**
```
modules/ingestion/search/
├─ search.port.ts          # SearchPort interface + SEARCH_PORT Symbol + SearchOptions + NormalizedSearchResult
├─ search.errors.ts        # SearchRateLimitError, SearchUnavailableError, SearchAuthError (extend DomainError)
├─ search.factory.ts       # useFactory function: ConfigService → SearchPort (exhaustive switch on SearchProvider enum)
└─ providers/
   ├─ tavily.schemas.ts    # Zod schema for raw Tavily API response
   └─ tavily.provider.ts   # TavilySearchProvider implements SearchPort
```

### D4: `EmbeddingUnavailableError` as first-class domain error vs generic `AiProviderError`

**Decision:** New typed class `EmbeddingUnavailableError extends DomainError` in `ai.errors.ts`.

**Why:** `AiDomain.ensureProductEmbedding()` needs to catch embedding failures specifically to degrade to text search. Catching generic `AiProviderError` or `Error` would also catch LLM generation failures — wrong scope. A named error type makes the degradation branch explicit and type-safe.

**Caller pattern:**
```ts
try {
  await this.ensureProductEmbedding(productId, text);
} catch (err) {
  if (err instanceof EmbeddingUnavailableError) {
    // degrade to MongoDB text search
  } else {
    throw err;
  }
}
```

### D5: `LlmRouterService` construction — keep concrete providers in `ai.module.ts` useFactory

**Decision:** `ai.module.ts` wires concrete providers as `useFactory` with `inject: [GeminiProvider, OpenAiCompatibleProvider]`, then provides them under `LLM_PRIMARY_PORT` / `LLM_FALLBACK_PORT` tokens. `LlmRouterService` only knows the tokens and the `LlmPort` interface.

**Why:** Keeps concrete class knowledge at the composition root (module), zero changes required to domain code when swapping providers. Test files inject mock objects directly under the tokens without importing concrete classes.

## Risks / Trade-offs

| Risk | Mitigation |
|------|-----------|
| `stripMarkdownFences` regex matches content it should not | Regex is anchored to start/end of trimmed string with `^` and `$` and the `s` flag; unit tests cover nested JSON with backtick strings, plain JSON (no-op), and actual fenced responses |
| New `EmbeddingUnavailableError` not caught in callers that previously caught `Error` | Only one call site (`AiDomain.ensureProductEmbedding`) — audited before merge; task explicitly covers adding the degradation catch |
| `retryAfterMs` from `Retry-After: <date-string>` header (HTTP-date format) | Parse only integer seconds format; if `parseInt` returns `NaN`, fall back to exponential backoff — no crash |
| `SEARCH_PROVIDER` exhaustiveness only catches missing cases at compile time | Acceptable — TypeScript `never` exhaustiveness check in the factory switch is enforced by `tsc` in CI via `pnpm typecheck` |

## Migration Plan

1. All changes are additive to the public API surface of `AiModule` exports (`AiDomain`, `EvidenceGateService`) — no call sites in other modules change.
2. `LlmRouterService` constructor signature changes — only `ai.module.ts` constructs it. No breaking change to callers.
3. `env.ts` adds `SEARCH_PROVIDER` with default `"TAVILY"` — existing deployments without the env var continue to work.
4. `.env.example` updated to document `SEARCH_PROVIDER=TAVILY`.
5. No database migrations, no collection changes, no API endpoint changes.
6. Rollback: revert `ai.module.ts`, `llm.router.ts`, and `llm.port.ts / llm.helpers.ts` to previous state — no data loss possible.
