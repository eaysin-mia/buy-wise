# Tasks

## 1. Fixture and Oracle Correction

- [x] 1.1 Audit every existing matching fixture against
  `buildMatchDecision`; fix only incorrect expected result/state/condition
  values and verify a representative fixture matrix.
- [x] 1.2 Add matching fixtures for same product, different variant, different
  generation, bundle, refurbished/used, insufficient information, accessory
  exclusion, identifier conflict, brand/model conflict, and false-positive merge.
- [x] 1.3 Replace generic evidence booleans with typed claims, valid evidence
  IDs, support states, stale/conflict flags, and unresolved placeholder cases.
- [x] 1.4 Add evidence fixtures for valid ID, missing ID, unsupported number,
  unsupported specification, stale evidence, conflicting sources, partial
  support, valid claim without numeric placeholder, and invalid evidence set.
- [x] 1.5 Separate provider fixture outcomes from provider implementation tests
  and add success, 429, timeout, invalid JSON, fallback, Retry-After,
  retry exhaustion, deadline exhaustion, and bounded-execution fixtures.

## 2. Matching Metric Implementation

- [x] 2.1 Update the evaluator to compare result and applicable state/confidence
  oracles for every matching fixture and calculate the correct denominator.
- [x] 2.2 Calculate matching false-positive rate only from fixtures marked
  false-positive and ensure critical false-positive fixtures block the gate.
- [x] 2.3 Add focused Vitest tests proving matching accuracy is meaningful and
  fixture oracle mismatches fail precisely.

## 3. Evidence Metric Implementation

- [x] 3.1 Replace evidence coverage's generic boolean formula with claim-level
  coverage from valid evidence IDs and unsupported claim counts.
- [x] 3.2 Verify unresolved numeric/specification placeholders remain
  UNVERIFIED and never increase evidence coverage.
- [x] 3.3 Add stale, conflicting, partial, missing-ID, outside-valid-set, and
  unsupported fixtures with focused Evidence Gate tests.

## 4. Provider Metric and Testing Implementation

- [x] 4.1 Update provider fixture classification so success, fallback, timeout,
  invalid JSON, retry exhaustion, and deadline exhaustion have explicit
  implementation oracles.
- [x] 4.2 Add deterministic Vitest coverage for 429, Retry-After, timeout,
  invalid JSON, fallback, retry exhaustion, deadline exhaustion, and privacy-safe
  provider logs.
- [x] 4.3 Keep live-provider smoke opt-in and never use live providers in normal
  evaluation; verify no live observation is inferred.

## 5. Threshold and Quality Gate Implementation

- [x] 5.1 Make matchingAccuracy, evidenceCoverage,
  matchingFalsePositiveRate, unsupportedClaimCount, jsonSchemaPassRate, and
  suitePassRate blocking in the versioned threshold config.
- [x] 5.2 Set provider success/fallback thresholds from deterministic fixture
  definitions only, with documented limits and blocking behavior.
- [x] 5.3 Add minimum, maximum, blocking/non-blocking threshold tests and exact
  exit-code tests for pass and fail.
- [x] 5.4 Preserve unavailable P50/P95, provider cost, completion, and failure
  metrics until real observations exist.

## 6. Reporting and Privacy

- [x] 6.1 Add fixture-derived, unavailable, live-provider-smoke, and no-live-
  observation labels to report output.
- [x] 6.2 Print threshold failures and current metrics clearly and keep JSON
  report fields free of prompts, bodies, evidence text, credentials, and IDs.
- [x] 6.3 Add privacy-safe report shape tests and exact report pass/fail tests.

## 7. Documentation and Validation

- [x] 7.1 Update `docs/AI_EVALUATION.md` with corrected metric formulas,
  representative fixture policy, threshold rationale, and diagnostic baseline
  caveat.
- [x] 7.2 Update fixture and threshold schema documentation and package scripts
  if their paths or report behavior changes.
- [x] 7.3 Run `pnpm --filter api eval:ai` and record baseline versus final
  fixture-derived metrics without presenting them as product benchmarks.
- [x] 7.4 Run `pnpm --filter api test`, `pnpm --filter api typecheck`,
  `pnpm --filter api lint`, and `pnpm --filter api build`; document exact
  commands and results.
- [x] 7.5 Verify no live provider was used and all unavailable metrics remain
  null with privacy-safe report output.

## Workflow follow-up

- Archive this change after implementation review and verification are complete.
