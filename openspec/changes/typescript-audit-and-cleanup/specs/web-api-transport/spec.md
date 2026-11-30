# Spec Delta: web-api-transport

## Purpose

Aligns frontend API transport payloads with `@buywise/dtos` contracts, consolidates client/server HTTP error parsing, and removes unused legacy TypeScript interfaces.

## ADDED Requirements

### Requirement: Research follow-up client sends CreateResearchMessageDto payload
The frontend research API client SHALL construct follow-up message requests matching `CreateResearchMessageSchema` (`{ content, productIds?, variantIds? }`) rather than `{ question }`.

#### Scenario: Sending a follow-up message with optional product mentions
- **WHEN** `askResearchFollowUp` is called with `sessionId` and a `CreateResearchMessageDto` payload (`content` and optional `productIds` / `variantIds`)
- **THEN** it sends `{ content, productIds, variantIds }` to `POST /v1/research/:id/messages`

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
