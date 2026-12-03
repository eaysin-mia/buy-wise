# Spec Delta

## ADDED Requirements

### Requirement: ReportView adapts layout for meta-help and mode-specific reports
`ReportView` SHALL render a clean capability overview with clickable starter prompts for `META_HELP` reports, and SHALL tailor section prominence for `QUICK` (price-first) and `COMPARE` (comparison-first) reports without stacking redundant alert banners.

#### Scenario: Meta-help report renders guidance without shopping verdict banners
- **WHEN** `ReportView` renders a report generated for a `META_HELP` query
- **THEN** it displays the capability explanation and clickable starter prompts without `Insufficient Data` or stale-snapshot warning alerts

### Requirement: ResearchChat streams follow-up assistant replies in real time
`ResearchChat` and its follow-up mutation hook SHALL consume `POST /v1/research/:id/messages/stream` via SSE to render assistant text progressively as chunks arrive, replacing the streaming buffer with the persisted `ResearchMessageDto` and `EvidenceChip` citations on the `done` event.

#### Scenario: Streaming follow-up renders progressively and attaches evidence chips
- **WHEN** a user submits a follow-up question in `/research/[id]`
- **THEN** `ResearchChat` displays incoming text deltas immediately and renders verified `EvidenceChip` badges once the `done` event arrives
