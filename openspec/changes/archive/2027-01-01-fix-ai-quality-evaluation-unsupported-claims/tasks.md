# Tasks

## 1. Evidence Metric Correction

- [x] 1.1 Separate valid evidence classification from unsupported-claim counting and verify the AI evaluation passes with unsupported claim count 0.
- [x] 1.2 Add focused tests for expected UNVERIFIED claims and supported claims with invalid evidence IDs and verify they pass.

## 2. Validation

- [x] 2.1 Run `pnpm --filter api eval:ai` and verify exit code 0 with all required metrics at or above threshold.
- [x] 2.2 Run the requested API test, typecheck, lint, and build commands and verify they pass.

## Workflow follow-up

- Archive this change after validation and verify the archived result.
