# ai-quality-evaluation Specification

## Purpose

Provides deterministic, repeatable measurement of BuyWise's AI pipelines,
Evidence Gate, provider behavior, latency, and privacy controls with a
reviewable quality gate.

## Requirements

### Requirement: Versioned golden evaluation fixtures
The evaluation suite SHALL load deterministic versioned fixtures that contain
representative searches, exact product identifiers, URLs, ambiguity,
constraints, variants, conflicting/stale/unsupported evidence, and English,
Bangla, or Banglish input across supported launch categories.

#### Scenario: Valid fixture set loads
- **WHEN** the evaluator loads a conforming fixture directory
- **THEN** every fixture validates against the fixture schema and expected
  values come only from fixture fields or verified records

#### Scenario: Missing or malformed fixture is rejected
- **WHEN** a fixture file is missing, malformed, or references an unsupported
  expected result
- **THEN** fixture loading fails with a privacy-safe validation message and
  the quality gate does not pass

### Requirement: Query, matching, evidence, and review evaluation
The evaluator SHALL calculate query-parser, product-matching, evidence-grounding,
and review-analysis results from fixture expectations.

#### Scenario: Query parsing is measured
- **WHEN** a query fixture includes expected category, brand, model, budget,
  country/currency, usage, required/preferred/excluded features, priorities,
  and clarification decisions
- **THEN** the report records field-level and aggregate query-parser accuracy
  plus structured-output schema pass rate

#### Scenario: Matching false positives are blocking
- **WHEN** a fixture represents same-product, variant, generation, bundle,
  refurbished/used, or insufficient-information matching
- **THEN** false-positive merge fixtures block the quality gate and
  classification accuracy and false-positive rate are reported

#### Scenario: Evidence and unsupported claims are measured
- **WHEN** evidence fixtures include valid IDs, missing IDs, unsupported
  numbers/specifications, stale evidence, and conflicting sources
- **THEN** the report records evidence coverage, supported/partial/unverified
  counts, unsupported-claim count, stale-data rate, and verified-number injection

#### Scenario: Review analysis is measured
- **WHEN** review fixtures include customer, professional, community, isolated,
  recurring, and unsupported issue examples
- **THEN** the report evaluates themes, sentiment, recurring issues, source
  distinction, and fabricated-issue prevention

### Requirement: Provider and latency evaluation
The evaluator SHALL measure provider success/fallback/retry/timeout behavior
and privacy-safe latency outcomes using mocks or real observations.

#### Scenario: Provider failure behavior is measured
- **WHEN** fixtures exercise success, 429, timeout, fallback, JSON parse
  failure, retry, bounded execution, and provider timing cases
- **THEN** provider success/fallback rates, retry counts, failure count, source
  failure rate, and structured timing observations are reported

#### Scenario: Live provider use is opt-in
- **WHEN** normal evaluation is run
- **THEN** no live paid provider or external website is invoked

#### Scenario: Opt-in smoke test is isolated
- **WHEN** a live-provider smoke test is explicitly enabled
- **THEN** it is the only opt-in path that may call a provider, and it reports
  whether provider cost data is supported and reliable

### Requirement: Quality gate and report output
The evaluator SHALL produce both human-readable and JSON reports and SHALL use
versioned thresholds to return exit code `0` or `1`.

#### Scenario: Quality gate passes
- **WHEN** every configured blocking threshold passes and no critical
  unsupported-claim or matching false-positive fixture fails
- **THEN** the evaluator returns exit code `0`

#### Scenario: Quality gate fails
- **WHEN** a critical fixture fails or a configured threshold is unmet
- **THEN** the evaluator returns exit code `1` and identifies the failed metric
  or fixture without including secrets or raw evidence text

#### Scenario: Report is persisted safely
- **WHEN** evaluation completes
- **THEN** the report is printed to the console and written to an ignored or
  explicitly outside-source report location using privacy-safe fields only

### Requirement: Privacy-safe evaluation observations
The evaluation output SHALL exclude credentials, prompts, provider response
bodies, raw evidence text, user queries, reviewer names, and profile identifiers.

#### Scenario: Sensitive fields are absent
- **WHEN** evaluation logs or reports provider, research, or fixture outcomes
- **THEN** only metric, ID/correlation, outcome, provider name, and timing
  fields are present
