# ingestion/url-and-feed-pipeline Specification

## Purpose

Safely fetch external product and seller pages with SSRF, `robots.txt`, and per-domain rate limits, extract normalized Schema.org JSON-LD data without retaining raw HTML, and expose source transparency, URL resolution, and product refresh endpoints.

## Requirements

### Requirement: Outbound HTTP enforces robots.txt and per-domain rate limits
The outbound fetcher SHALL validate HTTPS/HTTP URLs against active allowlisted source domains, block private/loopback IP ranges, enforce `robots.txt` rules when enabled for the fetch, and enforce per-domain `rateLimitPerMinute` limits before issuing requests.

#### Scenario: Disallowed path in robots.txt blocks fetch
- **WHEN** a source enables `respectsRobotsTxt` and its `robots.txt` disallows the target path
- **THEN** the fetcher aborts before requesting the page and records a `BLOCKED` ingestion error

#### Scenario: Domain exceeding per-minute rate limit is throttled
- **WHEN** outbound requests to a domain exceed its configured `rateLimitPerMinute`
- **THEN** the fetcher rejects or delays excess calls with a rate-limit signal instead of flooding the target host

#### Scenario: API integrations opt out of robots.txt lookup
- **WHEN** a configured search API integration fetches its vendor endpoint with `respectsRobotsTxt` disabled
- **THEN** the fetcher skips `robots.txt` retrieval while still enforcing host allowlists, timeouts, and size caps

### Requirement: Snapshots store content hashes without raw HTML
The ingestion pipeline SHALL compute a SHA-256 `contentHash` over fetched content and discard raw HTML bodies after parsing structured Schema.org `Product` JSON-LD and normalized attributes.

#### Scenario: Schema.org Product JSON-LD extracted and normalized
- **WHEN** a fetched page contains valid Schema.org `Product` and `Offer` JSON-LD metadata
- **THEN** the parser extracts normalized prices in integer minor units with ISO 4217 currency, availability, identifiers, specs, and SHA-256 `contentHash` without persisting HTML

### Requirement: Public source registry and URL resolution endpoints
The API SHALL expose `GET /v1/sources` (`@OptionalAuth()`) for public source transparency and `POST /v1/products/resolve` (`@Session()`) to match inputs or safely ingest URLs from active allowlisted source domains, returning `202 Accepted`.

#### Scenario: Pasting an unsupported URL domain is rejected
- **WHEN** an authenticated or guest user calls `POST /v1/products/resolve` with `inputType: "URL"` whose domain does not match an active registered source
- **THEN** the API returns `422 Unprocessable Entity` (`VALIDATION_ERROR`) without performing an outbound fetch so the UI can prompt product-name search

#### Scenario: Resolving an allowed source URL returns accepted job reference
- **WHEN** a user calls `POST /v1/products/resolve` with an active allowlisted `source.domain` URL
- **THEN** the system performs safe resolution or enqueues background ingestion and returns `202 Accepted`

### Requirement: Lease-protected product refresh endpoint
The API SHALL expose `POST /v1/products/:id/refresh` (`@Session()`) claiming an atomic `product.refresh.lockedUntil` lease before queuing refresh work so concurrent refresh requests for the same product coalesce cleanly.

#### Scenario: Concurrent refresh reuses active lease
- **WHEN** two users request `POST /v1/products/:id/refresh` while an unexpired `product.refresh.lockedUntil` lease exists
- **THEN** the system returns `202 Accepted` with `{ productId, state, lockedUntil }` referencing the active refresh lease without spawning duplicate refresh jobs
