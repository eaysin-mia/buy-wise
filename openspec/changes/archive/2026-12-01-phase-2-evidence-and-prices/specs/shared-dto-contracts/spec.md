# Spec Delta

## ADDED Requirements

### Requirement: Phase 2 enums and DTO subpath exports
`@buywise/dtos` SHALL export all Phase 2 enums (`SourceType`, `SourceStatus`, `SourceCapability`, `IngestionMethod`, `SellerType`, `Availability`, `ListingStatus`, `MatchResult`, `MatchState`, `MatchMethod`, `ListingFlag`, `FlagSeverity`, `WarrantyProvider`, `PriceStatus`, `EvidenceSubject`, `ClaimKind`, `EvidenceStatus`, `ExtractionMethod`, `RunKind`, `RunTrigger`, `RunStatus`, `IngestionErrorCode`) and expose Zod DTO schemas under `@buywise/dtos/sources`, `@buywise/dtos/listings`, `@buywise/dtos/prices`, and `@buywise/dtos/evidence`.

#### Scenario: Subpath imports resolve cleanly
- **WHEN** `apps/api` or `apps/web` imports schemas and inferred types from `@buywise/dtos/sources`, `@buywise/dtos/listings`, `@buywise/dtos/prices`, or `@buywise/dtos/evidence`
- **THEN** TypeScript resolves all types and Zod schemas with strict validation
