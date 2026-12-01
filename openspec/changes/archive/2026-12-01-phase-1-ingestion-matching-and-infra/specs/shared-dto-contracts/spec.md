# Spec Delta

## ADDED Requirements

### Requirement: Job queue and ingestion pipeline enums and DTO contracts
`@buywise/dtos` SHALL export `JobTypeSchema`, `JobStatusSchema`, and minor-unit conversion helpers, while `@buywise/dtos/sources` exports public source, manual run, `Job`, `PageSnapshot`, and `ParsedPageOffer` schemas, `@buywise/dtos/catalog` exports `ResolveProductSchema` and refresh DTOs, and `@buywise/dtos/matching` exports entity matching contracts.

#### Scenario: Ingestion, catalog, and matching DTO subpath imports validate cleanly
- **WHEN** `apps/api` or `apps/web` parses payloads using `@buywise/dtos/sources` (`PublicSourceSchema`, `TriggerSourceRunSchema`, `JobSchema`), `@buywise/dtos/catalog` (`ResolveProductSchema`, `ProductRefreshResponseSchema`), or `@buywise/dtos/matching` (`EntityMatchDecisionSchema`)
- **THEN** TypeScript types and runtime Zod validation succeed across subpath exports without circular dependencies or duplicate `@buywise/dtos/ingestion` exports
