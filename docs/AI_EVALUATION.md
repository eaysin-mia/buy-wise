# AI Quality Evaluation

The AI evaluation suite uses deterministic Vitest fixtures and existing
BuyWise AI, matching, Evidence Gate, and provider behavior. Normal evaluation
does not connect to MongoDB production data, live websites, or live paid
providers.

## Run

```bash
pnpm --filter api eval:ai
pnpm --filter api eval:ai:live
```

`eval:ai` runs the Vitest evaluation and writes
`.evaluation/ai-quality-report.json`. Exit code `0` means the quality gate
passed; exit code `1` means a blocking threshold or fixture failed.
`eval:ai:live` is opt-in and defaults to a skipped smoke test. When enabled,
it performs one bounded Gemini structured-response smoke test from the
repository's opt-in script. It does not use production user data.

## Fixture Format

Golden fixtures live at `apps/api/test/evaluation/fixtures/golden.json`.

Each fixture includes:

- `id`: stable fixture identifier
- `category`: `SMARTPHONE`, `LAPTOP`, or `HEADPHONES`
- `language`: `English`, `Bangla`, or `Banglish`
- `kind`: `QUERY`, `MATCHING`, `EVIDENCE`, `REVIEW`, or `PROVIDER`
- `severity`: `critical`, `blocking`, or `advisory`
- `input`: deterministic test input
- `expected`: exact fixture-derived oracle

Fixtures must use synthetic or verified fixture values. Never add production
prices, specifications, user queries, personal identifiers, or reviewer names.

## Threshold Configuration

`apps/api/test/evaluation/fixtures/thresholds.json` is the versioned threshold
source. Rules support `minimum`, `maximum`, and `blocking`.

Blocking rules cover matching accuracy, matching false-positive rate,
evidence coverage, unsupported claims, JSON/schema pass rate, suite pass rate,
and provider success. The current diagnostic suite should be reported as
failing whenever it detects unsupported evidence or weak blocking metrics.
Provider success and fallback thresholds are based only on deterministic
fixture outcomes or explicitly opt-in live observations.
Latency thresholds are not inferred because no measured research baseline
exists. P50/P95 values remain `unavailable` until real or explicit
representative timing observations are recorded.

The suite now blocks weak results rather than reporting a pass. The following
thresholds are blocking:

- Matching accuracy minimum: `95%`.
- Matching false-positive maximum: `0`.
- Evidence coverage minimum: `85%`.
- Unsupported-claim maximum: `0`.
- JSON/schema pass minimum: `95%`.
- Provider success minimum: `100%` in deterministic fixtures.
- Suite pass minimum: `100%`.

`providerFallbackRate` and stale/source-failure maxima are versioned but are
not blocking in the current threshold file.

## Metrics

- **Query parser accuracy:** fixture fields matched by the query parser.
- **Product matching accuracy:** fixture classifications matched by existing
  matching rules.
- **Matching false-positive rate:** merged matches that belong to a blocking
  false-positive fixture.
- **Evidence coverage:** evidence-backed fixture claims divided by claims
  considered by the fixture set.
- **Unsupported-claim count:** fixture claims expected to be
  `SUPPORTED` or `PARTIAL` that have no valid evidence ID or remain unresolved.
  Deliberate `UNVERIFIED` negative fixtures are valid oracle outcomes and are
  not implementation failures.
- **Current deterministic suite status:** The current fixture suite passes
  20 evaluation tests with matching accuracy `100%`, evidence coverage `85%`,
  unsupported claims `0`, provider success `100%`, and suite pass `100%`.
  These values describe fixture behavior only.
- **JSON/schema pass rate:** provider or pipeline outputs that satisfy Zod.
- **Provider success/fallback rate:** observed fixture outcomes.
- **P50/P95 research and stage latency:** measured observations only.
- **Completion/failure count:** research observations in fixture or real runs.
- **Stale-data rate:** stale evidence fixtures divided by evidence fixtures.
- **Source-failure rate:** failed source observations divided by source
  observations.
- **Suite pass rate:** evaluation fixtures passing as a suite.
- **Provider cost:** emitted only from a supported, reliable provider field.

## Live Provider Smoke Test

Set `EVAL_LIVE_PROVIDER=1` only when an explicitly reviewed smoke test is
added. The `eval:ai:live` package script sources `apps/api/.env` if present.
Never enable live-provider use in normal CI, never use production user data,
and keep retries and timeout bounded. Do not log raw prompts or provider
response bodies.

Example opt-in command:

```bash
EVAL_LIVE_PROVIDER=1 pnpm --filter api eval:ai:live
```

## Privacy and Prompt/Model Updates

- Never add credentials or environment values to fixtures or reports.
- Never log raw prompts, provider response bodies, raw queries, evidence text,
  reviewer names, or profile identifiers.
- Add or update fixtures before changing a prompt or model.
- Review every newly failing critical fixture and threshold change.
- Do not weaken a false-positive or unsupported-claim blocker to make the suite
  pass.
- Keep normal evaluation deterministic and live-provider-free.
