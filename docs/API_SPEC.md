# BuyWise — REST API Specification (`docs/API_SPEC.md`)

Single source of truth for the NestJS 12 (`apps/api`) REST API surface. All Zod schemas, inferred DTO types, enums, and machine-readable error codes live in `@buywise/dtos`.

---

## 1. General Conventions

| Topic                 | Rule                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| :-------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Base Paths**        | `/v1/*` (app routes), `/api/auth/*` (Better Auth `toNodeHandler`), `/internal/*` (cron/job runners).                                                                                                                                                                                                                                                                                                                                             |
| **Auth Levels**       | • `PUBLIC`: No auth required (`@Public()` decorator)<br>• `OPTIONAL`: Attaches session if present (`@OptionalAuth()`)<br>• `SESSION`: Any valid session, including anonymous guests (`@Session()`)<br>• `ACCOUNT`: Registered, non-anonymous, email-verified user<br>• `EDITOR`: `editor` or `admin` role<br>• `ADMIN`: `admin` role<br>• `INTERNAL`: Valid `x-internal-secret` header (`INTERNAL_JOB_SECRET`); excluded from web proxy rewrites |
| **IDs**               | 24-hex MongoDB `ObjectId` string. `userId` is Better Auth's string ID.                                                                                                                                                                                                                                                                                                                                                                           |
| **Money**             | Integer minor units + ISO 4217 currency: `{ "amountMinor": 6490000, "currency": "BDT" }`.                                                                                                                                                                                                                                                                                                                                                        |
| **Timestamps**        | ISO 8601 UTC string (`YYYY-MM-DDTHH:mm:ss.sssZ`).                                                                                                                                                                                                                                                                                                                                                                                                |
| **Pagination**        | Cursor-based: `?limit=20&cursor=<opaque>`. Response: `{ "items": [...], "nextCursor": "<token>" \| null }`.                                                                                                                                                                                                                                                                                                                                      |
| **Errors**            | `{ "statusCode": number, "code": string, "message": string, "details"?: object }` via one global `HttpExceptionFilter`. Machine-readable `code` comes from `@buywise/dtos/common`.                                                                                                                                                                                                                                                          |
| **Status Codes**      | Direct JSON payloads (no `{ success, data }` envelope). `200` for reads/upserts/action `POST`s (`@HttpCode(200)`), `201` for sync creates, `202` for async jobs, `204` (empty body) for `DELETE`, `302` for `/v1/out/:listingId`.                                                                                                                                                                                                      |
| **Idempotency**       | Require `Idempotency-Key` header on `POST /v1/research`, `POST /v1/me/alerts`, and `POST /v1/me/saved`. Server stores the key on the target document (unique index, partial `{createdAt > now-24h}`). On duplicate key (11000), return the original `200`/`202` response without re-processing.                                                                                                                                                  |
| **Long-Running Work** | Return `202 Accepted` with `{ id }`. Clients poll `GET` (no SSE/WebSockets).                                                                                                                                                                                                                                                                                                                                                                     |
| **Validation**        | `StandardSchemaValidationPipe` (`@nestjs/common`) with `@Body({ schema })` / `@Query({ schema })` / `@Param('id', { schema })` using Zod schemas from `@buywise/dtos/<module>` (use `z.stringbool()` for query booleans). |
| **Rate Limiting**     | Mongo-backed shared limiter:<br>• Anonymous reads: 60 req/min per IP<br>• `POST /v1/research`: 5/hr per guest, 20/day per registered account<br>• `POST /v1/products/resolve`: 10 req/min<br>• `POST /v1/products/:id/refresh`: 1 per 6 hours per product<br>• `EDITOR`/`ADMIN` endpoints (`/v1/admin/*`): 300 req/min per user                                                                                                                                      |
| **Freshness**         | All price responses include `observedAt` and `lastCheckedAt` so UI can show staleness warnings.                                                                                                                                                                                                                                                                                                                                                  |
| **Merged Entities**   | `GET /v1/products/:idOrSlug` on a `MERGED` product returns `200` with `{ redirectTo: "/p/<newSlug>" }`.                                                                                                                                                                                                                                                                                                                                          |

---

## 2. Better Auth Endpoints (`/api/auth/*`)

Handled natively by Better Auth `1.7.x` (`toNodeHandler(auth)`) with `@better-auth/mongo-adapter` (`admin` + `anonymous` plugins). Do not hand-write these routes; verify active schema via Better Auth's `openAPI()` plugin in dev.

| Group              | Method & Path (under `/api/auth`)                                                                                                                                                                                                                                                                                                                                                                                                                   |
| :----------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Session**        | `GET /get-session`, `POST /sign-out`, `POST /revoke-session`, `POST /revoke-other-sessions`, `POST /revoke-all-sessions`                                                                                                                                                                                                                                                                                                                            |
| **Anonymous**      | `POST /sign-in/anonymous`, `POST /delete-anonymous-user`                                                                                                                                                                                                                                                                                                                                                                                            |
| **Email/Password** | `POST /sign-up/email`, `POST /sign-in/email`, `GET /verify-email`, `POST /request-password-reset`, `POST /reset-password`                                                                                                                                                                                                                                                                                                                           |
| **Account**        | `POST /change-email`, `POST /change-password`, `POST /delete-user`, `GET /list-accounts`, `POST /link-account`, `POST /unlink-account`                                                                                                                                                                                                                                                                                                              |
| **Admin Plugin**   | `GET /admin/list-users`, `GET /admin/get-user`, `POST /admin/create-user`, `POST /admin/update-user`, `POST /admin/remove-user`, `POST /admin/set-user-password`, `POST /admin/set-role`, `POST /admin/ban-user`, `POST /admin/unban-user`, `POST /admin/impersonate-user`, `POST /admin/stop-impersonating`, `POST /admin/list-user-sessions`, `POST /admin/revoke-user-session`, `POST /admin/revoke-user-sessions`, `POST /admin/has-permission` |

---

## 3. Catalog & Discovery (`/v1/*`)

| Method | Endpoint               | Auth       | Description                                                                                                                                                                                          |
| :----- | :--------------------- | :--------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET`  | `/v1/search`           | `OPTIONAL` | Query: `q`, `category`, `brand`, `minPrice`, `maxPrice`, `currency`, `country`, `rating`, `availability`, `seller`, `sort`, `limit`, `cursor`. Returns products, facets, price ranges, alternatives. |
| `GET`  | `/v1/categories`       | `OPTIONAL` | Full category tree or filtered by `?parent=<id>`.                                                                                                                                                    |
| `GET`  | `/v1/categories/:slug` | `OPTIONAL` | Category details, `variantOptionKeys`, `defaultComparisonKeys`.                                                                                                                                      |
| `GET`  | `/v1/brands`           | `OPTIONAL` | List brands with optional prefix filter.                                                                                                                                                             |
| `GET`  | `/v1/brands/:slug`     | `OPTIONAL` | Brand details and top products.                                                                                                                                                                      |
| `GET`  | `/v1/spec-definitions` | `OPTIONAL` | Spec schemas by `?categoryId=<id>` (includes inherited ancestor specs).                                                                                                                              |
| `GET`  | `/v1/review-themes`    | `OPTIONAL` | Active review themes, optionally filtered by `?categoryId=<id>`.                                                                                                                                     |
| `GET`  | `/v1/sources`          | `OPTIONAL` | Public source registry (name, type, domain) for transparency.                                                                                                                                        |

---

## 4. Product Details & Comparison (`/v1/products/*`, `/v1/compare`, `/v1/out/*`)

All product endpoints accept `country` (default from user preference, else `BD`) and `currency` (default `BDT`).

| Method | Endpoint                         | Auth       | Description                                                                                                                                        |
| :----- | :------------------------------- | :--------- | :------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET`  | `/v1/products/:idOrSlug`         | `OPTIONAL` | Overview: brand, category, lifecycle, images, default variant, resolved `specs`, freshness, refresh state (or `{ redirectTo }` if merged).         |
| `GET`  | `/v1/products/:id/variants`      | `OPTIONAL` | All variants with normalized option matrix.                                                                                                        |
| `GET`  | `/v1/products/:id/listings`      | `OPTIONAL` | Seller offers. Query: `variantId`, `condition` (`NEW` \| `OPEN_BOX` \| `REFURBISHED` \| `USED` \| `NON_NEW`), `sellerType`, `sort` (`price` \| `total` \| `seller`). Returns `outPath` (`/v1/out/:listingId`), `flags`, `isAffiliate`, and `savingsVsNewMinor` (for non-`NEW` offers). |
| `GET`  | `/v1/products/:id/price-summary` | `OPTIONAL` | From `variantPriceSummary`: current lowest, all-time & 30/90/365d stats, `changePct`, `PriceStatus`.                                               |
| `GET`  | `/v1/products/:id/price-history` | `OPTIONAL` | Daily series from `priceDaily`. Query: `variantId`, `range` (`30d` \| `90d` \| `365d` \| `all`).                                                   |
| `GET`  | `/v1/products/:id/specs`         | `OPTIONAL` | Resolved specs grouped by `specDefinition.group`, including `claimed` vs `measured` on conflicts.                                                  |
| `GET`  | `/v1/products/:id/evidence`      | `OPTIONAL` | Underlying evidence records (`subject`, `subjectKey`, `claimKind`, source URL, `observedAt`).                                                      |
| `GET`  | `/v1/products/:id/insight`       | `OPTIONAL` | Rating distribution, theme stats, pros/concerns summary, analyzed counts.                                                                          |
| `GET`  | `/v1/products/:id/reviews`       | `OPTIONAL` | Paginated review excerpts (`kind`, `sentiment`, `themeKey`, `variantId`, `cursor`). Excerpts only (≤500 chars).                                    |
| `GET`  | `/v1/products/:id/issues`        | `OPTIONAL` | _(Phase 2)_ Clustered recurring complaints with counts, prevalence %, confidence, and representative snippets.                                     |
| `GET`  | `/v1/products/:id/community`     | `OPTIONAL` | _(Phase 2)_ Community posts labeled as community opinion.                                                                                          |
| `GET`  | `/v1/products/:id/alternatives`  | `OPTIONAL` | Query: `type` (`successor` \| `alternative` \| `accessory` \| `bundle`), `pricePosition` (`cheaper` \| `similar` \| `premium`), `sameBrand`, `includeConditionAlternatives` (default `true`). Returns `productAlternatives` and `conditionAlternatives` (`OPEN_BOX` / `REFURBISHED` / `USED` listings with `savingsVsNewMinor` and `outPath`). |
| `GET`  | `/v1/products/:id/warranty`      | `OPTIONAL` | _(Phase 2)_ Warranty terms by country (`MANUFACTURER`, `OFFICIAL_DISTRIBUTOR`, `SELLER`).                                                          |
| `GET`  | `/v1/products/:id/cost-items`    | `OPTIONAL` | _(Phase 2)_ Ownership cost items + computed total for `?horizonMonths=<n>` (or reason if incomplete).                                              |
| `GET`  | `/v1/compare`                    | `OPTIONAL` | Compare up to 3 variants (`?variantIds=a,b,c&country=`). Normalized spec table, prices, ratings, issues, warranty. Resolves `MERGED` products/variants transparently instead of `404`. Never declares a single winner. |
| `GET`  | `/v1/out/:listingId`             | `OPTIONAL` | Every user-clickable product/seller link routes here. Converts `canonicalUrl` via `source.affiliate.linkTemplate` when `source.affiliate.enabled` is true (or uses `outboundUrl`), falls back to `canonicalUrl`, validates `http(s)` scheme, and returns `302`. Sets no tracking cookies; stores no click logs. |

---

## 5. Entity Resolution & Refresh

| Method | Endpoint                   | Auth      | Description                                                                                                                                                                                                                                  |
| :----- | :------------------------- | :-------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST` | `/v1/products/resolve`     | `SESSION` | Body: `{ input, inputType }` (`PRODUCT_NAME`, `MODEL_NUMBER`, `URL`, `CATEGORY`). Matches existing products or creates a `DRAFT` product from a whitelisted `source.domain` URL (via `SafeFetcher`) and returns `202 { researchSessionId }`. |
| `POST` | `/v1/products/:id/refresh` | `SESSION` | Claims `product.refresh.lockedUntil` lease and queues refresh jobs.                                                                                                                                                                          |

---

## 6. AI Research & Follow-up (`/v1/research/*`)

| Method   | Endpoint                      | Auth      | Description                                                                                                                |
| :------- | :---------------------------- | :-------- | :------------------------------------------------------------------------------------------------------------------------- |
| `POST`   | `/v1/research`                | `SESSION` | Body: `{ rawInput, inputType, mode, country, currency, productIds?, variantIds?, requirements? }`. Parses intent via Query AI (using attached `@`-mention IDs when provided); returns `202 { id, status?, clarifications? }`. Ambiguous `NATURAL_LANGUAGE` queries may return `status: "NEEDS_CLARIFICATION"` (max 1 skippable turn; does not consume quota until queued). |
| `POST`   | `/v1/research/:id/clarify`    | `SESSION` | Body: `{ answers?, skip? }`. Submits clarification answers (or skips) for a `NEEDS_CLARIFICATION` session, transitions to `QUEUED`, and starts research (consumes quota here). |
| `GET`    | `/v1/research`                | `SESSION` | Current user/guest research history (newest first).                                                                        |
| `GET`    | `/v1/research/:id`            | `SESSION` | Session status, `stages` progress, `intent`, `productIds`, `reportId` (owner only).                                        |
| `POST`   | `/v1/research/:id/cancel`     | `SESSION` | Marks session `CANCELLED` and cancels queued jobs.                                                                         |
| `GET`    | `/v1/research/:id/report`     | `SESSION` | Evidence-gated `researchReport` with `verdict`, `sections`, `fit`, `priceSnapshot`, and `staleAfter`.                      |
| `POST`   | `/v1/research/:id/regenerate` | `SESSION` | Rebuilds report from latest DB data. Counts against daily quota.                                                           |
| `GET`    | `/v1/research/:id/messages`   | `SESSION` | Follow-up Q&A history.                                                                                                     |
| `POST`   | `/v1/research/:id/messages`   | `SESSION` | Body: `{ content, productIds?, variantIds? }`. Ask follow-up question grounded strictly in stored session evidence. |
| `DELETE` | `/v1/research/:id`            | `SESSION` | Hard delete session, report, and messages.                                                                                 |
| `GET`    | `/v1/research/share/:token`   | `PUBLIC`  | Returns read-only `researchReport` for a shared session. Only accessible when `researchSession.isShared = true`.          |
| `POST`   | `/v1/research/:id/share`      | `SESSION` | Sets `isShared: true` and generates `shareToken`. Returns `{ shareToken }`. Owner only.                                    |
| `DELETE` | `/v1/research/:id/share`      | `SESSION` | Sets `isShared: false` and clears `shareToken`. Owner only.                                                                |

---

## 7. User Data & Alerts (`/v1/me/*`) — Phase 2

Requires `ACCOUNT` auth (non-anonymous, email-verified).

| Method            | Endpoint                        | Auth      | Description                                                                                                                                                              |
| :---------------- | :------------------------------ | :-------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET`, `PUT`      | `/v1/me/preferences`            | `ACCOUNT` | Read/update country, currency, locale, importance levels, preferred/avoided brands, notification channels. `GET` returns `200` with all fields `null` / `[]` if no preference document exists yet for the user — never `404`. `PUT` upserts. |
| `GET`             | `/v1/me/saved`                  | `ACCOUNT` | List saved products with current price summary.                                                                                                                          |
| `POST`            | `/v1/me/saved`                  | `ACCOUNT` | Save variant: `{ variantId, country, notes?, tags?, preferredSellerIds?, tracking? }`.                                                                                   |
| `PATCH`, `DELETE` | `/v1/me/saved/:id`              | `ACCOUNT` | Update notes/tags/tracking or remove saved item.                                                                                                                         |
| `GET`             | `/v1/me/watchlist`              | `ACCOUNT` | Derived view: `savedProduct` where `tracking.enabled` + active alerts + recent price changes.                                                                            |
| `GET`             | `/v1/me/alerts`                 | `ACCOUNT` | List user's price alerts.                                                                                                                                                |
| `POST`            | `/v1/me/alerts`                 | `ACCOUNT` | Create alert: `{ variantId, country, type, basis, targetPriceMinor?, percentDrop?, sellerIds?, conditions?, mode, cooldownHours, channels }`. Deduplicated by `ruleKey`. Rejects `PERCENT_DROP` with `400` if no active `currentLowest` / `baselinePriceMinor` is available. |
| `PATCH`, `DELETE` | `/v1/me/alerts/:id`             | `ACCOUNT` | Update or delete alert.                                                                                                                                                  |
| `POST`            | `/v1/me/alerts/:id/pause`       | `ACCOUNT` | Pause alert.                                                                                                                                                             |
| `POST`            | `/v1/me/alerts/:id/resume`      | `ACCOUNT` | Resume paused alert.                                                                                                                                                     |
| `GET`             | `/v1/me/notifications`          | `ACCOUNT` | Paginated in-app notifications.                                                                                                                                          |
| `POST`            | `/v1/me/notifications/:id/read` | `ACCOUNT` | Mark one notification read.                                                                                                                                              |
| `POST`            | `/v1/me/notifications/read-all` | `ACCOUNT` | Mark all notifications read.                                                                                                                                             |

---

## 8. Admin & Moderation (`/v1/admin/*`)

| Method                 | Endpoint                                                       | Auth     | Description                                                                                                                |
| :--------------------- | :------------------------------------------------------------- | :------- | :------------------------------------------------------------------------------------------------------------------------- |
| `POST`, `PATCH`        | `/v1/admin/brands`, `/v1/admin/brands/:id`                     | `EDITOR` | Create/update brands.                                                                                                      |
| `POST`, `PATCH`        | `/v1/admin/categories`, `/v1/admin/categories/:id`             | `EDITOR` | Create/update categories.                                                                                                  |
| `POST`, `PATCH`        | `/v1/admin/spec-definitions`, `/v1/admin/spec-definitions/:id` | `EDITOR` | Create/update spec definitions.                                                                                            |
| `POST`, `PATCH`        | `/v1/admin/products`, `/v1/admin/products/:id`                 | `EDITOR` | Create/update/publish products.                                                                                            |
| `POST`                 | `/v1/admin/products/:id/merge`                                 | `EDITOR` | `{ intoId }`: repoints identifiers, variants, listings, saved items, alerts; logs audit.                                   |
| `POST`, `PATCH`        | `/v1/admin/products/:id/variants`, `/v1/admin/variants/:id`    | `EDITOR` | Create/update variants.                                                                                                    |
| `POST`                 | `/v1/admin/variants/:id/merge`                                 | `EDITOR` | Merge duplicate variants; logs audit.                                                                                      |
| `POST`, `DELETE`       | `/v1/admin/products/:id/identifiers`                           | `EDITOR` | Add/remove `productIdentifier` rows.                                                                                       |
| `GET`                  | `/v1/admin/listings`                                           | `EDITOR` | Review queue (default `match.state=NEEDS_REVIEW`).                                                                         |
| `POST`                 | `/v1/admin/listings/:id/match`                                 | `EDITOR` | Confirm/reassign `variantId` (`CONFIRMED`).                                                                                |
| `POST`                 | `/v1/admin/listings/:id/reject`                                | `EDITOR` | Reject listing match (`REJECTED`).                                                                                         |
| `POST`                 | `/v1/admin/listings/:id/block`, `.../unblock`                  | `EDITOR` | Set listing status `BLOCKED` / `ACTIVE`.                                                                                   |
| `POST`                 | `/v1/admin/evidence/:id/retract`                               | `EDITOR` | Retract false evidence (`RETRACTED`); triggers spec re-resolution.                                                         |
| `GET`                  | `/v1/admin/themes`                                             | `EDITOR` | List themes (e.g., `?status=DRAFT`).                                                                                       |
| `POST`                 | `/v1/admin/themes/:id/approve`                                 | `EDITOR` | Approve AI-proposed review theme.                                                                                          |
| `POST`                 | `/v1/admin/issues/:id/dismiss`                                 | `EDITOR` | Dismiss false issue cluster.                                                                                               |
| `GET`, `POST`, `PATCH` | `/v1/admin/sources`, `/v1/admin/sources/:id`                   | `ADMIN`  | Manage source adapters & policies.                                                                                         |
| `POST`                 | `/v1/admin/sources/:id/disable`                                | `ADMIN`  | Disable source.                                                                                                            |
| `POST`                 | `/v1/admin/sources/:id/run`                                    | `ADMIN`  | Queue manual ingestion job for source.                                                                                     |
| `GET`                  | `/v1/admin/ingestion-runs`                                     | `ADMIN`  | Filter ingestion logs by source/status.                                                                                    |
| `GET`                  | `/v1/admin/audit`                                              | `ADMIN`  | Filter `adminAuditLog` by target/actor.                                                                                    |
| `GET`                  | `/v1/admin/metrics`                                            | `ADMIN`  | Research quality & system health metrics from MongoDB (evidence coverage %, stale %, failure rates, latency) — see PRD §7. |
| `GET`                  | `/v1/admin/storage`                                            | `ADMIN`  | Collection sizes against Atlas Free 0.5 GB budget.                                                                         |

---

## 9. Internal Cron & Health (`/internal/*`, `/health`, `/ready`)

| Method | Endpoint                | Auth       | Description                                                                                                                              |
| :----- | :---------------------- | :--------- | :--------------------------------------------------------------------------------------------------------------------------------------- |
| `POST` | `/internal/jobs/tick`   | `INTERNAL` | Every 10 min: claims due `job` rows with lease and runs within 30–45s budget.                                                            |
| `POST` | `/internal/jobs/daily`  | `INTERNAL` | Daily: `priceDaily` rollups, `variantPriceSummary` recompute, `rateLimit`/anonymous cleanup, stuck-session reaper, 400 MB storage guard. |
| `POST` | `/internal/jobs/weekly` | `INTERNAL` | Weekly: stale review re-analysis, issue clusters, relationship refresh.                                                                  |
| `GET`  | `/health`               | `PUBLIC`   | Liveness probe (process up, no DB call).                                                                                                 |
| `GET`  | `/ready`                | `PUBLIC`   | Readiness probe (verifies MongoDB connection via ping).                                                                                  |

---

## 10. Standard Response & Error Samples

### Success Samples

**Single Resource (`200 OK`) — `GET /v1/products/:idOrSlug`**
```json
{
  "id": "65f1a2b3c4d5e6f7a8b9c0d1",
  "slug": "sony-wh-1000xm5",
  "name": "Sony WH-1000XM5",
  "lifecycle": "ACTIVE",
  "defaultVariantId": "65f1a2b3c4d5e6f7a8b9c0d2"
}
```

**Merged Product Redirect (`200 OK`) — `GET /v1/products/:idOrSlug`**
```json
{
  "redirectTo": "/p/sony-wh-1000xm5"
}
```

**Cursor-Paginated List (`200 OK`) — `GET /v1/search` / `GET /v1/products/:id/reviews`**
```json
{
  "items": [
    {
      "id": "65f1a2b3c4d5e6f7a8b9c0d1",
      "slug": "sony-wh-1000xm5",
      "name": "Sony WH-1000XM5",
      "lowestPrice": { "amountMinor": 3850000, "currency": "BDT" }
    }
  ],
  "nextCursor": "eyJfaWQiOiI2NWYxYTJiM2M0ZDVlNmY3YThiOWMwZDEifQ=="
}
```

**Empty List (`200 OK` — never `404`)**
```json
{
  "items": [],
  "nextCursor": null
}
```

**Async Job Accepted (`202 Accepted`) — `POST /v1/research`**
```json
{
  "id": "65f1a2b3c4d5e6f7a8b9c0e0"
}
```

**Delete (`204 No Content`) — `DELETE /v1/research/:id`**
Empty response body.

### Error Samples

**Validation Error (`400 Bad Request`)**
```json
{
  "statusCode": 400,
  "code": "VALIDATION_ERROR",
  "message": "Validation failed",
  "details": {
    "fieldErrors": {
      "targetPriceMinor": ["Expected integer, received float"]
    }
  }
}
```

**Unauthenticated (`401 Unauthorized`)**
```json
{
  "statusCode": 401,
  "code": "UNAUTHORIZED",
  "message": "Authentication required"
}
```

**Account Required / Forbidden (`403 Forbidden`)**
```json
{
  "statusCode": 403,
  "code": "ACCOUNT_REQUIRED",
  "message": "Verified registered account required"
}
```

**Not Found (`404 Not Found`)**
```json
{
  "statusCode": 404,
  "code": "NOT_FOUND",
  "message": "Product not found"
}
```

**Conflict / Duplicate (`409 Conflict`)**
```json
{
  "statusCode": 409,
  "code": "CONFLICT",
  "message": "Alert rule already exists for this variant and condition"
}
```

**Business / Phase Rule Violation (`422 Unprocessable Entity`)**
```json
{
  "statusCode": 422,
  "code": "PHASE_UNSUPPORTED",
  "message": "WEB_PUSH notifications are not supported in Phase 2"
}
```

**Rate Limited / Quota Exceeded (`429 Too Many Requests` + `Retry-After` header)**
```json
{
  "statusCode": 429,
  "code": "RATE_LIMITED",
  "message": "Daily research quota exceeded",
  "details": {
    "retryAfterSeconds": 3600
  }
}
```

**Upstream AI / DB Unavailable (`503 Service Unavailable` + optional `Retry-After` header)**
```json
{
  "statusCode": 503,
  "code": "UPSTREAM_UNAVAILABLE",
  "message": "AI provider temporarily unavailable, please retry",
  "details": {
    "retryAfterSeconds": 30
  }
}
```
