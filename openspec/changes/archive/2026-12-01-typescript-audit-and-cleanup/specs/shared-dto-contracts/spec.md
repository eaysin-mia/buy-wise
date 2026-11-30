# Spec Delta: shared-dto-contracts

## Purpose

Defines runtime-validatable Zod schemas, inferred TypeScript DTO types, and bounded enum contracts in `@buywise/dtos` shared across backend and frontend packages.

## ADDED Requirements

### Requirement: Error codes support both runtime Zod validation and constant lookup
The shared DTO package SHALL export both a Zod enum schema (`ErrorCodeSchema`) and a constant lookup object (`ErrorCode`) for all platform error codes so HTTP filters and API clients can validate error codes at runtime.

#### Scenario: Valid error code passes schema validation
- **WHEN** a response payload contains `code: "AI_QUOTA_EXCEEDED"`
- **THEN** `ErrorCodeSchema.safeParse` succeeds and narrows the value to `ErrorCode`

#### Scenario: Unknown error code is rejected by schema validation
- **WHEN** a response payload contains an unrecognized string such as `"UNKNOWN_XYZ"`
- **THEN** `ErrorCodeSchema.safeParse` fails validation

### Requirement: Evidence ID arrays in AI DTOs enforce upper bounds
All AI DTO schemas that accept or return `evidenceIds` arrays SHALL enforce a maximum length of 20 items, consistent with research synthesizer and message schemas.

#### Scenario: Review analyzer and alternative engine cap evidence IDs at 20
- **WHEN** a review analysis or alternative engine output contains more than 20 `evidenceIds` on a single item
- **THEN** schema validation rejects the oversized array

### Requirement: Sub-schemas export inferred TypeScript types
Every named object schema in `@buywise/dtos` that is referenced as a field or parameter across workspace boundaries SHALL export an inferred `z.infer` TypeScript type.

#### Scenario: Query parser and synthesizer sub-types are importable
- **WHEN** an API domain service or web component imports `ParsedRequirementDto`, `ParsedPriorityDto`, `FitItemBadgeDto`, `ProductFitDto`, or `ReportSectionDraftDto` from `@buywise/dtos/ai`
- **THEN** TypeScript resolves the inferred types without requiring local type re-declarations

### Requirement: Country and currency codes use shared normalized ISO schemas
All DTOs accepting country or currency codes SHALL reuse shared `CountryCodeSchema` (2-letter uppercase ISO) and `CurrencyCodeSchema` (3-letter uppercase ISO) from `@buywise/dtos`, normalizing lowercase inputs to uppercase.

#### Scenario: Lowercase ISO codes are normalized
- **WHEN** a DTO payload provides `country: "bd"` or `currency: "bdt"`
- **THEN** schema parsing trims and normalizes them to `"BD"` and `"BDT"`

#### Scenario: Invalid ISO code length fails validation
- **WHEN** a DTO payload provides `country: "BGD"` or `currency: "TAKA"`
- **THEN** schema parsing rejects the input
