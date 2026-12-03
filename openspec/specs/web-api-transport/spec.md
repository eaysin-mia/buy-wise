# web-api-transport Specification

## Purpose

Aligns frontend API transport payloads with `@buywise/dtos` contracts, consolidates client/server HTTP error parsing, and removes unused legacy TypeScript interfaces.

## Requirements

### Requirement: Research follow-up client sends CreateResearchMessageDto payload
The frontend research API client SHALL send `CreateResearchMessageDto` (`{ content, productIds?, variantIds? }`) to `POST /v1/research/:id/messages`, parse responses against `PostResearchMessageResponseSchema`, and parse report responses against `ResearchReportSchema`.

#### Scenario: Sending a follow-up message with optional product mentions
- **WHEN** `askResearchFollowUp` is called with `sessionId` and a `CreateResearchMessageDto` payload
- **THEN** it sends `{ content, productIds, variantIds }` to `POST /v1/research/:id/messages` and parses the response with `PostResearchMessageResponseSchema`

#### Scenario: Fetching a research report validates against ResearchReportSchema
- **WHEN** `getResearchReport` fetches `GET /v1/research/:id/report`
- **THEN** it parses the response using `ResearchReportSchema` including `verdict`, `sections`, `fit`, `priceSnapshot`, and `sources`

### Requirement: Client and server fetchers share unified API error parsing
`apiClient` and `apiServer` SHALL parse non-OK JSON error responses through one shared helper that validates against `ErrorCodeSchema` and defaults to `ErrorCode.INTERNAL_ERROR`.

#### Scenario: Non-OK API response throws typed ApiError
- **WHEN** either `apiClient` or `apiServer` receives a non-2xx JSON response with `{ error: { code, message, statusCode } }`
- **THEN** the shared parser constructs an `ApiError` with the validated `ErrorCode` or `ErrorCode.INTERNAL_ERROR` fallback

### Requirement: Unused legacy plain TypeScript interfaces are removed
Unused plain interfaces in `apps/web/types/index.ts` that duplicate Zod-backed DTO patterns SHALL be removed so `@buywise/dtos` remains the single source of truth for API contracts.

#### Scenario: No unused legacy API interfaces remain in web types
- **WHEN** typechecking `apps/web` after cleanup
- **THEN** `ApiErrorResponse`, `PaginatedResult`, and `ActionResult` are no longer defined as unbacked plain interfaces in `apps/web/types/index.ts`

### Requirement: Frontend feature API clients cover research lifecycle and catalog discovery
`apps/web/features/` SHALL provide Zod-validated `lib/api.ts` functions and TanStack Query v5 hooks (`hooks/queries.ts`, `hooks/mutations.ts`) using `API_ROUTES` for all `/v1/research/*` operations and public `/v1/search`, `/v1/products/*`, `/v1/compare`, `/v1/brands`, and `/v1/categories` reads.

#### Scenario: Research lifecycle and catalog queries infer types from @buywise/dtos
- **WHEN** web components use feature hooks for research sessions, clarifications, sharing, search, product details, listings, prices, or evidence
- **THEN** responses are parsed with `@buywise/dtos` Zod schemas and TanStack Query v5 infers types without manual `useQuery<T>` generics or hardcoded `/v1/*` route strings
