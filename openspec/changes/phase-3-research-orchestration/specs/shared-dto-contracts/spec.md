# Spec Delta

## ADDED Requirements

### Requirement: Research session, report, message, and sharing DTO contracts
`@buywise/dtos/research` SHALL export complete Zod schemas and `z.infer` types for research requests, sessions, clarification and share params, paginated histories, reports, messages, and sharing, and `@buywise/dtos/ai` SHALL export `ResearchSynthesizerInputSchema` and `ResearchSynthesizerInputDto` for verified synthesis context.

#### Scenario: Research DTO schemas validate API requests and responses
- **WHEN** `apps/api` or `apps/web` validates `/v1/research/*` payloads using `@buywise/dtos/research` or `@buywise/dtos/ai`
- **THEN** `CreateResearchSchema`, `ResearchSessionSchema` (with `brandNames`/`productNames`), `ClarificationAnswersSchema`, `ShareTokenParamSchema`, `ResearchStageCountsSchema`, `ResearchReportSchema` (with `USER_ANALYSIS`), `ResearchMessageSchema`, `PaginatedResearchSessionsSchema`, `ShareResearchResponseSchema`, and `ResearchSynthesizerInputSchema` validate shapes strictly and share inferred TypeScript types

### Requirement: Job payload and internal operational result DTO contracts
`@buywise/dtos/sources` `JobPayloadSchema` SHALL accept an optional `researchSessionId` (`ObjectIdStringSchema`) alongside existing ingestion target fields, and `@buywise/dtos/sources` SHALL export `InternalTickResultSchema` (`InternalTickResultDto`) and `DailyPriceRollupResultSchema` (`DailyPriceRollupResultDto`) so controllers and services never export ad-hoc HTTP result interfaces.

#### Scenario: RESEARCH_STAGE job payload passes JobPayloadSchema validation
- **WHEN** a `RESEARCH_STAGE` job is enqueued or read with `{ researchSessionId }`
- **THEN** `JobPayloadSchema.safeParse` validates the 24-hex ObjectId string and exposes typed `JobPayloadDto`
