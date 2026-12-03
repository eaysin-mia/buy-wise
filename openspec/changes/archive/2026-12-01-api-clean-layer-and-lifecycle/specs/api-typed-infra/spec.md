# Spec Delta

## ADDED Requirements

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
