# Spec Delta

## ADDED Requirements

### Requirement: LLM provider attempts emit privacy-safe latency telemetry
The system SHALL make each LLM provider attempt diagnosable by provider, elapsed time, outcome, retry/fallback status, and request/session correlation without logging prompt contents, credentials, or personal data.

#### Scenario: LLM provider attempt succeeds
- **WHEN** an LLM provider attempt returns a valid result
- **THEN** a structured timing event records the provider, elapsed time, outcome, and available research correlation identifiers

#### Scenario: LLM provider attempt fails or falls back
- **WHEN** an LLM provider attempt fails, is retried, or triggers fallback
- **THEN** each attempt and its outcome are distinguishable in telemetry without exposing prompt contents or credentials

### Requirement: Research LLM retries respect the remaining execution budget
When research orchestration supplies an execution deadline, LLM provider attempts, retry delays, and fallback attempts SHALL fit within the remaining budget; the router SHALL stop retrying and return a typed failure when they cannot.

#### Scenario: No safe time remains for another provider attempt
- **WHEN** the remaining research budget is shorter than the bounded provider attempt or retry delay
- **THEN** the router does not start that attempt and returns a typed failure for the orchestrator to persist

#### Scenario: Primary failure leaves insufficient time for fallback
- **WHEN** the primary provider fails and the remaining budget cannot safely cover a fallback attempt
- **THEN** the router does not start fallback and returns a typed failure rather than exceeding the research deadline
