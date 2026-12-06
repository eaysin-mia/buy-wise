# Spec Delta

## MODIFIED Requirements

### Requirement: Research creation enforces Idempotency-Key deduplication and role-aware quotas

`POST /v1/research` (`@Session()`) SHALL require an `Idempotency-Key` header, enforce 24-hour idempotent replay without re-running queries or charging extra quota, create the `researchSession` in `QUEUED` status immediately without blocking on `ai.parseQuery`, and reject new queued sessions exceeding `1`/hour for anonymous guests or `20`/day for registered users.

#### Scenario: Missing or blank Idempotency-Key header is rejected

- **WHEN** a client sends `POST /v1/research` without a non-empty `Idempotency-Key` header
- **THEN** the API responds with `400 Bad Request` (`VALIDATION_ERROR`) without creating a session

#### Scenario: Replaying an Idempotency-Key within 24 hours returns the cached response

- **WHEN** the same user resends `POST /v1/research` with a previously used `Idempotency-Key` within 24 hours
- **THEN** the API returns `202 Accepted` with the original `{ id, status?, clarifications? }` payload without creating a duplicate session or consuming quota

#### Scenario: Exceeding guest or registered quota returns 429 AI_QUOTA_EXCEEDED

- **WHEN** an anonymous user has 1 or a registered user has 20 non-clarification sessions queued within the quota window
- **THEN** `POST /v1/research` responds with `429` (`AI_QUOTA_EXCEEDED`)

#### Scenario: POST /v1/research returns 202 QUEUED immediately before LLM query parsing

- **WHEN** a user submits a valid research request to `POST /v1/research`
- **THEN** the API persists the `QUEUED` session and returns `202 Accepted` with `{ id, status: "QUEUED" }` without awaiting `ai.parseQuery`

## ADDED Requirements

### Requirement: Anonymous guest research transfers to permanent user on Better Auth account linking

Better Auth's `anonymous` plugin SHALL invoke `AuthAccountLinkRegistry` in `onLinkAccount` so that when an anonymous guest signs up or signs in to a permanent account, `ResearchService` atomically reassigns their `researchSession`, `researchReport`, and `researchMessage` records to the permanent `userId`.

#### Scenario: Guest signs up after first research and keeps their report

- **WHEN** an anonymous guest completes 1 research session and then registers or signs in via Better Auth
- **THEN** `onLinkAccount` transfers their `researchSession`, `researchReport`, and `researchMessage` records to the new user account within a transaction

### Requirement: Background query parsing refunds quota for clarification, meta-help, and out-of-scope outcomes

When `ResearchOrchestratorService` executes `ai.parseQuery` in the background and resolves the session to `NEEDS_CLARIFICATION`, `META_HELP`, or `OUT_OF_SCOPE`, it SHALL clear `quotaChargedAt` on the session so the user's quota is not consumed.

#### Scenario: Meta-help or unclarified query does not consume guest quota

- **WHEN** a guest submits an ambiguous or meta-help query that transitions to `NEEDS_CLARIFICATION` or `META_HELP` during background `parseQuery`
- **THEN** `quotaChargedAt` is cleared on the session so the guest retains their 1 free research prompt
