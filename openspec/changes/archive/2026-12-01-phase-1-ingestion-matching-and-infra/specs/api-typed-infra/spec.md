# Spec Delta

## ADDED Requirements

### Requirement: Mongo-backed shared rate limit guard on public and user routes
The infra layer (`apps/api/src/infra/rate-limit/`) SHALL provide a Mongo-backed `RateLimitGuard` registered via `APP_GUARD` with `useExisting` after `AuthGuard` and `RolesGuard`, enforcing shared IP default, user, and canonical product limits (`X-RateLimit-*` + `Retry-After`) while exempting `@SkipRateLimit()` routes without touching Better Auth's internal `rateLimit` collection.

#### Scenario: Exceeding endpoint rate limit returns 429 with Retry-After
- **WHEN** a client or authenticated user exceeds a configured limit (`60 req/min` shared IP default, `10 req/min` resolve, `1/6h` canonical per-product refresh, `300 req/min` admin)
- **THEN** the guard sets the `Retry-After` and `X-RateLimit-*` headers and rejects the request with `429 Too Many Requests` and `RATE_LIMIT_EXCEEDED`

#### Scenario: Requests within window succeed atomically and probes bypass limits
- **WHEN** concurrent requests arrive within the window or a request targets a `@SkipRateLimit()` route (`/health`, `/ready`, `/internal/jobs/*`)
- **THEN** atomic MongoDB counter increments allow in-budget traffic and `@SkipRateLimit()` routes bypass rate limiting

### Requirement: Extended query parsing configured at HTTP bootstrap
The shared HTTP bootstrap helper SHALL configure Express 5 extended query parsing (`query parser` = `"extended"`) consistently across runtime and test applications.

#### Scenario: Nested query syntax parses deterministically
- **WHEN** the NestJS Express application initializes via the shared bootstrap helper
- **THEN** extended query parsing is active alongside `StandardSchemaValidationPipe` and CORS configuration
