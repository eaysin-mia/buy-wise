# web-search-provider Specification

## Purpose

Defines the swappable web search capability used during product research and spec discovery: a typed port contract, normalized domain error types, and a factory that selects the active provider from an environment enum without exposing any vendor SDK to domain code.

## Requirements

### Requirement: SearchPort defines the domain contract for web search
The system SHALL expose a `SearchPort` interface and `SEARCH_PORT` Symbol injection token that domain services use to request web search results. The interface SHALL declare `search(query: string, opts?: SearchOptions): Promise<NormalizedSearchResult[]>`. No domain service or controller SHALL import a concrete provider class directly.

#### Scenario: Domain uses only the port
- **WHEN** `IngestionDomain` or any domain service calls web search
- **THEN** it receives `NormalizedSearchResult[]` typed to the port contract, with no Tavily-specific or vendor-specific fields visible

### Requirement: Provider adapters translate vendor errors to domain errors
Every `SearchPort` adapter SHALL catch all vendor HTTP and SDK errors and translate them into one of the typed domain errors: `SearchRateLimitError`, `SearchUnavailableError`, or `SearchAuthError`. Vendor-specific error classes and HTTP status codes SHALL NOT propagate outside the adapter's `search()` method.

#### Scenario: Vendor returns 429
- **WHEN** the search provider HTTP response status is `429`
- **THEN** the adapter throws `SearchRateLimitError` with a `retryAfterMs` field populated from the `Retry-After` response header when present

#### Scenario: Vendor returns 5xx
- **WHEN** the search provider HTTP response status is `>= 500`
- **THEN** the adapter throws `SearchUnavailableError`

#### Scenario: Vendor returns 401 or 403
- **WHEN** the search provider HTTP response status is `401` or `403`
- **THEN** the adapter throws `SearchAuthError`

### Requirement: Provider adapters validate vendor payloads with Zod before mapping
Each adapter SHALL parse the raw vendor HTTP response with a Zod schema specific to that vendor before constructing `NormalizedSearchResult[]`. An invalid or empty vendor response SHALL throw `SearchUnavailableError`; it SHALL NOT silently produce empty results or use `any` casts.

#### Scenario: Vendor response missing required fields
- **WHEN** a vendor response body does not match the adapter's vendor Zod schema
- **THEN** the adapter throws `SearchUnavailableError` with a message describing the parse failure

### Requirement: Active provider is selected from SEARCH_PROVIDER env enum
The system SHALL select the active `SearchPort` implementation at boot from the `SEARCH_PROVIDER` environment variable (enum: `"TAVILY"`; default `"TAVILY"`). Adding a new enum value to `ApiEnv` and registering the new adapter in the factory SHALL be the only changes required to support a new provider. TypeScript exhaustiveness on the factory's `switch` SHALL cause a compile error when a new enum value has no corresponding case.

#### Scenario: SEARCH_PROVIDER is unset or matches default
- **WHEN** `SEARCH_PROVIDER` is not set or is `"TAVILY"`
- **THEN** `TavilySearchProvider` is injected under `SEARCH_PORT` at application boot

#### Scenario: Unsupported enum value added without factory case
- **WHEN** a new enum value is added to `SearchProvider` in `packages/dtos` but not wired in the factory
- **THEN** the TypeScript compiler reports an exhaustiveness error before the code can be deployed

### Requirement: SafeFetcher is used for all outbound search HTTP
Every `SearchPort` adapter SHALL route all outbound HTTP calls through `SafeFetcher`. Direct `fetch()` or third-party HTTP clients SHALL NOT be used outside of `SafeFetcher`.

#### Scenario: Search request to a vendor endpoint
- **WHEN** `TavilySearchProvider.search()` executes a query
- **THEN** the HTTP call is made through `SafeFetcher`, which enforces domain allowlist, rate limit, timeout, and SSRF protection

### Requirement: Search provider attempts emit privacy-safe latency telemetry

The system SHALL make each search-provider attempt diagnosable by provider, elapsed time, outcome, and request/session correlation without logging raw search queries, credentials, or personal data.

#### Scenario: Search provider returns results

- **WHEN** a search-provider attempt returns normalized results
- **THEN** a structured timing event records the provider, elapsed time, outcome, and available research correlation identifiers without the query text

#### Scenario: Search provider fails or times out

- **WHEN** a search-provider attempt fails or times out
- **THEN** telemetry records its elapsed time and normalized outcome without exposing raw vendor response bodies or credentials

### Requirement: Research search requests respect the remaining execution budget

When research orchestration supplies an execution deadline, outbound search-provider work SHALL be bounded by the remaining budget and SHALL return a normalized failure before the invocation deadline when it cannot complete safely.

#### Scenario: Search request cannot fit within the remaining budget

- **WHEN** the remaining research budget is shorter than the bounded search request
- **THEN** the provider does not leave an unbounded request running and returns a normalized failure for the research stage to persist
