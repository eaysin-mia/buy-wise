# Spec Delta

## ADDED Requirements

### Requirement: Out-of-scope fast gate without quota consumption
`POST /v1/research` SHALL fast-complete `OUT_OF_SCOPE` queries with a single `NoticeCode: OUT_OF_SCOPE` block without consuming user research quota or running the 9-stage pipeline.

#### Scenario: Out-of-scope request does not consume quota
- **WHEN** a user submits `"Write my English assignment about climate change"`
- **THEN** the session completes immediately with `OUT_OF_SCOPE` notice and zero quota charge

### Requirement: Deterministic sample notices and contradiction conflict blocks
The research orchestrator and domain rules SHALL emit `VARIANT_UNCLEAR` (when phone listings omit 4G/5G connectivity), `SOURCE_PARTIAL` (when a source page is reachable but price extraction fails), `CANNOT_PREDICT` (when asked to predict future sales without history), and `CANNOT_VERIFY` (when asked to verify seller authenticity/IMEI claims), plus `conflict` blocks when a site's prose contradicts its structured listings.

#### Scenario: Contradictory source text emits a conflict block
- **WHEN** a source's prose price range differs from its structured listing prices
- **THEN** the report includes a `conflict` block preserving both values instead of silently picking one

### Requirement: Clean v2 blocks-only persistence
The research orchestrator and `ResearchReportRepository` SHALL persist typed `blocks` (`schemaVersion: 2`) without persisting legacy `sections`.

#### Scenario: Completed research report persists blocks only
- **WHEN** `BUILD_REPORT` finalizes a research session
- **THEN** the saved `researchReport` document contains `schemaVersion: 2`, `blocks`, and `notices` without `sections`
