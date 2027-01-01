# Proposal

## Why

The AI quality gate reported three unsupported-claim failures because the evidence
fixture oracle counted deliberately UNVERIFIED fixture claims as unsupported
implementation claims. This conflated expected negative evidence cases with
unexpected grounding failures and prevented a passing quality gate.

## What Changes

- Separate evidence fixture oracle validation from global unsupported-claim
  counting.
- Count a claim as unsupported only when its fixture expects support but it has
  no valid evidence ID or is unresolved.
- Keep deliberately UNVERIFIED and PARTIAL fixtures as valid fixture outcomes.
- Add focused tests for valid, invalid, missing, and partial evidence IDs.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

None.

## Impact

- Affects deterministic AI evaluation metric calculation in
  `apps/api/test/evaluation/fixture-metrics.ts`.
- Affects evaluation tests in
  `apps/api/test/evaluation/evaluation.spec.ts`.
- No product Evidence Gate rules, matching behavior, provider behavior,
  thresholds, or fixtures require weakening or modification.
