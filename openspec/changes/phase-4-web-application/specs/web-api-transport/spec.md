# Spec Delta

## MODIFIED Requirements

### Requirement: Research follow-up client sends CreateResearchMessageDto payload
The frontend research API client SHALL send `CreateResearchMessageDto` (`{ content, productIds?, variantIds? }`) to `POST /v1/research/:id/messages`, parse responses against `PostResearchMessageResponseSchema`, and parse report responses against `ResearchReportSchema`.

#### Scenario: Sending a follow-up message with optional product mentions
- **WHEN** `askResearchFollowUp` is called with `sessionId` and a `CreateResearchMessageDto` payload
- **THEN** it sends `{ content, productIds, variantIds }` to `POST /v1/research/:id/messages` and parses the response with `PostResearchMessageResponseSchema`

#### Scenario: Fetching a research report validates against ResearchReportSchema
- **WHEN** `getResearchReport` fetches `GET /v1/research/:id/report`
- **THEN** it parses the response using `ResearchReportSchema` including `verdict`, `sections`, `fit`, `priceSnapshot`, and `sources`

## ADDED Requirements

### Requirement: Frontend feature API clients cover research lifecycle and catalog discovery
`apps/web/features/` SHALL provide Zod-validated `lib/api.ts` functions and TanStack Query v5 hooks (`hooks/queries.ts`, `hooks/mutations.ts`) using `API_ROUTES` for all `/v1/research/*` operations and public `/v1/search`, `/v1/products/*`, `/v1/compare`, `/v1/brands`, and `/v1/categories` reads.

#### Scenario: Research lifecycle and catalog queries infer types from @buywise/dtos
- **WHEN** web components use feature hooks for research sessions, clarifications, sharing, search, product details, listings, prices, or evidence
- **THEN** responses are parsed with `@buywise/dtos` Zod schemas and TanStack Query v5 infers types without manual `useQuery<T>` generics or hardcoded `/v1/*` route strings
