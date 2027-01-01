# Proposal

## Why

BuyWise's AI quality suite can currently pass while matching, evidence, and
provider metrics remain weak because some thresholds are non-blocking and the
evaluator mixes fixture oracle data with implementation-dependent counts.
This correction makes the suite diagnostic and regression-safe before it is
used as evidence of prompt or model quality.

## What Changes

- Diagnose and repair incorrect matching fixture expectations and setup.
- Expand matching and evidence fixtures across all required result classes,
  conflicts, stale evidence, unsupported values, and evidence-ID edge cases.
- Separate provider fixture outcomes from provider implementation outcomes and
  add deterministic 429, timeout, invalid JSON, retry, fallback, exhaustion,
  and deadline tests.
- Make matching accuracy, evidence coverage, matching false-positive rate,
  unsupported-claim count, JSON/schema pass rate, suite pass rate, and provider
  success/fallback thresholds meaningful and versioned.
- Correct the quality gate so blocking thresholds and exact fixture failures
  set exit code `1`; retain live-provider observations, cost, and latency as
  unavailable until real observations exist.
- Keep all normal evaluation deterministic and live-provider-free.

## Capabilities

### New Capabilities

- None.

### Modified Capabilities

- `ai-quality-evaluation`: Strengthen fixture-derived metrics, threshold
  blocking behavior, provider/result separation, privacy-safe reports, and
  exact exit-code rules.
- `catalog/entity-matching`: Add representative golden classifications and
  false-positive blocking coverage.
- `evidence/evidence-and-specs`: Add coverage, unsupported-claim,
  stale/conflict, and evidence-ID correctness criteria.
- `ai-provider-and-gating`: Add deterministic provider outcome, retry,
  timeout, fallback, deadline, JSON, and privacy evaluation criteria.
- `research/session-and-orchestration`: Add verified-only latency, completion,
  failure, stale-data, source-failure, and provider-outcome measurement.

## Impact

- `apps/api/test/evaluation/`: Fixture schema, fixtures, evaluator, report
  generation, threshold logic, and Vitest tests
- `apps/api/package.json`: Evaluation and live-smoke scripts
- `apps/api/src/modules/{ai,matching,evidence,research}/`: Implementation fixes
  only where diagnostics show existing oracle or behavior bugs
- `docs/AI_EVALUATION.md`: Metric, threshold, fixture, and reporting guidance
- Validation: API unit tests, evaluation CLI, lint, typecheck, build
