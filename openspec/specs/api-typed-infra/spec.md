# api-typed-infra Specification

## Purpose

Ensures all API environment variables, module configuration, HTTP bootstrap settings, and error code mappings in `apps/api` are centrally validated with Zod and typed end-to-end without raw `process.env` reads.

## Requirements

### Requirement: All API environment variables are validated through Zod

The API environment schema SHALL include every environment variable consumed by `apps/api` (including `OBSERVE_APP_KEY` and `OBSERVE_APP_SECRET`), and runtime modules SHALL read configuration through typed NestJS `ConfigService` or a centralized `API_ENV` provider rather than raw `process.env`.

#### Scenario: AppModule and bootstrap read validated config

- **WHEN** the NestJS application initializes `ObserveModule`, configures CORS via `configureApp`, and starts listening on its HTTP port
- **THEN** it obtains `OBSERVE_APP_KEY`, `OBSERVE_APP_SECRET`, `WEB_ORIGIN`, and `PORT` from the Zod-validated environment configuration rather than reading `process.env` directly

### Requirement: HTTP exception filter maps status codes and error codes with strict ErrorCode typing

The global HTTP exception filter SHALL resolve HTTP status codes to `ErrorCode` using a typed lookup table and validate any explicit error `code` field against `ErrorCodeSchema`, falling back to `ErrorCode.INTERNAL_ERROR` if unrecognized.

#### Scenario: Standard NestJS HttpException maps to typed ErrorCode

- **WHEN** a `NotFoundException` or `BadRequestException` without a custom `code` is thrown
- **THEN** the exception filter returns `{ error: { code: "NOT_FOUND" | "VALIDATION_ERROR", ... } }` using the status-to-`ErrorCode` lookup map

#### Scenario: Custom HttpException with invalid code falls back safely

- **WHEN** an `HttpException` carries a non-standard `code` string not present in `ErrorCodeSchema`
- **THEN** the exception filter ignores the unrecognized string and falls back to the mapped status `ErrorCode` or `ErrorCode.INTERNAL_ERROR`

### Requirement: Request ID propagation across HTTP requests and error logs

The API HTTP layer SHALL assign or preserve an `x-request-id` correlation header on every incoming request and outgoing response, and include the correlation ID when logging unhandled `500` server errors.

#### Scenario: Missing request ID is generated and returned

- **WHEN** a client sends an HTTP request without an `x-request-id` header
- **THEN** the API generates a UUID `x-request-id` value, propagates it through the request lifecycle, and echoes it on the response `x-request-id` header

#### Scenario: Incoming request ID is preserved in responses and error logs

- **WHEN** a client sends an HTTP request with an `x-request-id` header and an unhandled exception occurs
- **THEN** the API echoes the same `x-request-id` on the `500` error response and includes it in the structured error log

### Requirement: Single shared MongoDB connection pool serves API and Better Auth

The API backend SHALL share one configured MongoDB connection pool (`maxPoolSize: 5`) across application persistence and Better Auth session storage so connection limits and `/ready` health checks cover both.

#### Scenario: Shared MongoClient is reused by Better Auth

- **WHEN** the NestJS API application initializes
- **THEN** Better Auth reuses the primary Mongoose connection's underlying `MongoClient` instead of opening a second connection pool to `MONGODB_URI`

### Requirement: Typed domain errors translate via ErrorCode and semantic kind without HTTP coupling

The global exception filter SHALL translate framework-agnostic domain errors carrying an `ErrorCode`, semantic error kind, and optional `retryAfterSeconds` into the standard HTTP status code, headers, and `{ error }` response body.

#### Scenario: Pure domain error maps to HTTP status without HttpException inheritance

- **WHEN** a pure domain or application operation throws a typed domain error with `ErrorCode.NOT_FOUND`, `ErrorCode.CONFLICT`, `ErrorCode.FORBIDDEN`, `ErrorCode.VALIDATION_ERROR`, or `ErrorCode.RATE_LIMIT_EXCEEDED`
- **THEN** the global exception filter maps it to the corresponding HTTP status (`404`, `409`, `403`, `422`, or `429` with `Retry-After`) and standard `{ error }` JSON envelope

#### Scenario: Upstream adapter errors preserve 429, 502, and 503 status codes

- **WHEN** an AI or search provider adapter throws a domain error categorized as rate-limited (`429`), bad gateway (`502`, such as upstream auth/parse failure), or unavailable (`503`)
- **THEN** the global exception filter preserves the semantic HTTP status (`429`, `502`, or `503`) alongside its typed `ErrorCode` and `{ error }` response body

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

### Requirement: Email provider configuration validated through Zod

`apiEnvSchema` SHALL validate `EMAIL_PROVIDER` (`'RESEND' | 'BREVO'`, default `'RESEND'`), `RESEND_API_KEY`, `BREVO_API_KEY`, and `EMAIL_FROM` (default `'BuyWise <noreply@buywise.local>'`).

#### Scenario: Production configuration selects Resend with verified sender

- **WHEN** `EMAIL_PROVIDER=RESEND`, `RESEND_API_KEY`, and `EMAIL_FROM` are configured
- **THEN** `InfraModule` binds the Resend email adapter as `EMAIL_PORT` using `EMAIL_FROM` as the default sender

### Requirement: Shared InfraModule EmailPort supports Resend and Brevo adapters

`InfraModule` SHALL export `EMAIL_PORT` wired via an exhaustive factory over `EMAIL_PROVIDER`, supporting `ResendEmailAdapter` (multi-part `html` and `text`, optional `idempotencyKey`, and retry with backoff on network/`5xx`/`429` without retrying other `4xx` errors) and `BrevoEmailAdapter`, with console fallback in non-production environments when no API key is set.

#### Scenario: Alert service and auth share InfraModule email transport

- **WHEN** `AlertsModule` or Better Auth dispatches an email with an optional `idempotencyKey`
- **THEN** both resolve `EMAIL_PORT` from `InfraModule`, log the provider email ID on success, and retry transient `429`/`5xx`/network errors without duplicating provider adapters

### Requirement: Better Auth dispatches verification, password reset, and email-change emails

`createAuthInstance` SHALL wire `emailVerification.sendVerificationEmail`, `emailAndPassword.sendResetPassword`, and `user.changeEmail.sendChangeEmailConfirmation` to `EmailPort` using escaped HTML and plain-text templates.

#### Scenario: User signs up or requests password reset in production

- **WHEN** Better Auth triggers `sendVerificationEmail`, `sendResetPassword`, or `sendChangeEmailConfirmation`
- **THEN** `EmailPort.send()` dispatches an email containing both HTML and plain-text action links without blocking on provider failures

### Requirement: Google OAuth is configured with complete server-side credentials

The API SHALL configure Google as a Better Auth social provider using server-only client credentials. Every non-test environment SHALL reject missing or partial Google credentials before serving authentication requests; test runs SHALL remain independent of live Google credentials.

#### Scenario: Interactive API starts with complete Google credentials

- **WHEN** a non-test API environment provides both Google OAuth client credentials
- **THEN** Better Auth enables Google sign-in and derives its callback from the configured authentication base URL

#### Scenario: Interactive API starts without Google credentials

- **WHEN** a non-test API environment omits both Google OAuth client credentials
- **THEN** environment validation fails before the API serves requests, preventing an unusable Google sign-in option

#### Scenario: API receives only one Google credential

- **WHEN** an API environment provides only the client ID or only the client secret
- **THEN** environment validation fails without logging or exposing the provided credential

#### Scenario: Tests run without live Google credentials

- **WHEN** the API starts in the test environment without Google OAuth credentials
- **THEN** tests can construct the existing auth configuration without making requests to Google

### Requirement: Google sign-in requests only identity information

Google authentication SHALL use the provider's standard sign-in identity scopes and SHALL NOT request unrelated Google APIs or additional user permissions.

#### Scenario: User authorizes BuyWise sign-in

- **WHEN** a user completes the standard Google OAuth sign-in flow
- **THEN** the flow requests only the identity information needed to authenticate the user
