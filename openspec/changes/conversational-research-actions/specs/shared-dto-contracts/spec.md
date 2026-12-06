## ADDED Requirements

### Requirement: Conversational action proposal and confirmation DTO contracts

`@buywise/dtos/research` SHALL define Zod schemas and inferred types for `ActionProposalStatusSchema` (`NEEDS_INPUT`, `READY_TO_CONFIRM`, `EXECUTED`, `CANCELLED`), discriminated-union `ProposedActionSchema`, `ActionProposalSchema`, `ConfirmResearchActionSchema`, and `CancelResearchActionSchema`, and SHALL attach optional `actionProposal` to `ResearchMessageSchema` and `PostResearchMessageResponseSchema`.

#### Scenario: Research message and follow-up response accept optional actionProposal

- **WHEN** an assistant `ResearchMessageDto` or `PostResearchMessageResponseDto` carries an `actionProposal`
- **THEN** `ResearchMessageSchema` and `PostResearchMessageResponseSchema` validate the `actionProposal` payload including `actionId`, `status`, and typed `action` fields

#### Scenario: ConfirmResearchActionSchema validates optional user overrides

- **WHEN** a client submits `POST /v1/research/:id/actions/confirm` with `actionId` and optional edited `preferencePatch` or `actionOverrides`
- **THEN** `ConfirmResearchActionSchema` validates the payload against the shared enum and money minor-unit constraints
