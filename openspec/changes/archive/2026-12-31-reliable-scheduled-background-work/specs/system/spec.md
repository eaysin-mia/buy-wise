# Spec Delta

## MODIFIED Requirements

### Requirement: Hardening & Security Verification
`apps/api` SHALL include unit/integration tests for mocked Gemini `429`
retry/fallback and ingestion → evidence → research flow, verify
`x-internal-secret` guard behavior and valid Vercel schedule authentication,
`WEB_ORIGIN` CORS, `next.config.ts` CSP headers, zero PII in LLM prompts, and
privacy-safe scheduled job telemetry.

#### Scenario: Gemini 429 rate-limit fallback
- **WHEN** the primary Gemini provider returns `429` with `Retry-After`
- **THEN** `LlmRouterService` emits structured warn telemetry and falls back
  cleanly without leaking vendor errors

#### Scenario: Scheduled request is tested across authentication states
- **WHEN** scheduled or manual internal tests omit the secret, supply an invalid
  secret, or supply the valid internal credential
- **THEN** the API rejects missing and invalid requests and accepts only the
  valid credential without exposing the secret

#### Scenario: Scheduled telemetry excludes sensitive content
- **WHEN** a tick or daily run completes, fails, or skips work
- **THEN** structured telemetry includes non-sensitive run metrics and request
  ID but excludes prompts, credentials, search text, provider bodies, user
  queries, and personal identifiers
