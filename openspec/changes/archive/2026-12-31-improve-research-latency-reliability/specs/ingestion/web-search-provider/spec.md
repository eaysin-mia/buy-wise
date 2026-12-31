# Spec Delta

## ADDED Requirements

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
