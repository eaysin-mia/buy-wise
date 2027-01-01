# Spec Delta

## MODIFIED Requirements

### Requirement: Research request and stage latency is attributable without recording query contents
The system SHALL emit structured timing data that correlates research request acceptance and stage outcomes by request and session identifiers without recording raw user input, credentials, or personal data. The evaluation suite SHALL calculate P50/P95 research and stage latency only from real observations or explicitly representative deterministic timing observations and SHALL report unavailable latency baselines rather than fabricating values.

#### Scenario: Research request timing is emitted
- **WHEN** the API accepts or rejects a research creation request
- **THEN** its timing event identifies the request, outcome, and elapsed time without including the submitted query text

#### Scenario: Research stage timing is available
- **WHEN** a research stage starts, completes, skips, or fails
- **THEN** its stage key, outcome, elapsed time, request correlation, and research session identifier are available for diagnosis without exposing prompts or credentials

#### Scenario: Evaluation reports P50/P95 latency
- **WHEN** observed research completion or stage duration samples exist
- **THEN** the report calculates P50 and P95 from those observations

#### Scenario: Baseline is unavailable
- **WHEN** no measured latency observations exist
- **THEN** the report marks P50/P95 as unavailable instead of inventing or
  estimating a benchmark

#### Scenario: Completion and failure rates are observed
- **WHEN** a research run has completion or failure observations
- **THEN** completion and failure counts are calculated only from those
  observations and remain unavailable otherwise

#### Scenario: Completion and failure rates are observed
- **WHEN** a research run has completion or failure observations
- **THEN** completion and failure counts are calculated only from those
  observations and remain unavailable otherwise

#### Scenario: Evaluation reports P50/P95 latency
- **WHEN** observed research completion or stage duration samples exist
- **THEN** the report calculates P50 and P95 from those observations

#### Scenario: Baseline is unavailable
- **WHEN** no measured latency observations exist
- **THEN** the report marks P50/P95 as unavailable instead of inventing or
  estimating a benchmark

#### Scenario: Completion and failure rates are observed
- **WHEN** a research run has completion or failure observations
- **THEN** completion and failure counts are calculated only from those
  observations and remain unavailable otherwise

#### Scenario: Evaluation reports P50/P95 latency
- **WHEN** observed research completion or stage duration samples exist
- **THEN** the report calculates P50 and P95 from those observations

#### Scenario: Baseline is unavailable
- **WHEN** no measured latency observations exist
- **THEN** the report marks P50/P95 as unavailable instead of inventing or
  estimating a benchmark

#### Scenario: Baseline is unavailable
- **WHEN** no measured latency observations exist
- **THEN** the report marks P50/P95 as unavailable instead of inventing or
  estimating a benchmark
