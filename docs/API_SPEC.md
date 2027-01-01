# BuyWise — REST API Specification (`docs/API_SPEC.md`)

Single source of truth for the NestJS 12 (`apps/api`) REST API surface. All Zod schemas, inferred DTO types, enums, and machine-readable error codes live in `@buywise/dtos`.

---

## 1. General Conventions

| Topic                 | Rule                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| :-------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Base Paths**        | `/v1/*` (app routes), `/api/auth/*` (Better Auth `toNodeHandler`), `/internal/*` (cron/job runners).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| **Auth Levels**       | • `PUBLIC`: No auth required (`@Public()` decorator)<br>• `OPTIONAL`: Attaches session if present (`@OptionalAuth()`)<br>• `SESSION`: Any valid session, including anonymous guests (`@Session()`)<br>• `ACCOUNT`: Registered, non-anonymous, email-verified user<br>• `EDITOR`: `editor` or `admin` role (bypasses `cookieCache` for authoritative check)<br>• `ADMIN`: `admin` role (bypasses `cookieCache` for authoritative check)<br>• `INTERNAL`: Valid `x-internal-secret: INTERNAL_JOB_SECRET` or matching Vercel schedule Bearer credential backed by `INTERNAL_JOB_SECRET`; routes execute no work when the credential is missing or invalid<br>Active `banned` accounts are rejected with `403 Forbidden`.                  |
| **IDs**               | 24-hex MongoDB `ObjectId` string. `userId` is Better Auth's string ID.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| **Money**             | Integer minor units + ISO 4217 currency: `{ "amountMinor": 6490000, "currency": "BDT" }`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| **Timestamps**        | ISO 8601 UTC string (`YYYY-MM-DDTHH:mm:ss.sssZ`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| **Pagination**        | Cursor-based: `?limit=20&cursor=<opaque>`. Response: `{ "items": [...], "nextCursor": "<token>" \| null }`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| **Errors**            | `{ "error": { "code": string, "message": string, "statusCode": number, "path": string, "timestamp": string } }` via one global `HttpExceptionFilter`. Machine-readable `code` comes from `@buywise/dtos` (`error-codes.ts`).                                                                                                                                                                                                                                                                                                                                                                                                       |
| **Status Codes**      | Direct JSON payloads (no `{ success, data }` envelope). `200` for reads/upserts/action `POST`s (`@HttpCode(200)`), `201` for sync creates, `202` for async jobs, `204` (empty body) for `DELETE`, `302` for `/v1/out/:listingId`.                                                                                                                                                                                                                                                                                                                                                                                                  |
| **Idempotency**       | Require `Idempotency-Key` header on `POST /v1/research`, `POST /v1/me/alerts`, and `POST /v1/me/saved`. Server stores the key on the target document (unique index, partial `{createdAt > now-24h}`). On duplicate key (11000), return the original `200`/`202` response without re-processing.                                                                                                                                                                                                                                                                                                                                    |
| **Long-Running Work** | Return `202 Accepted` with `{ id }`. Clients poll `GET` (no SSE/WebSockets).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| **Correlation & Latency** | Research request, stage, and provider timing events use `x-request-id` plus `sessionId` when available. Events contain only IDs, stage/provider names, outcome, and milliseconds; never raw user queries, prompts, credentials, or vendor response bodies.                                                                                                                                                                                                                                                                                                                                                                 |
| **Validation**        | `StandardSchemaValidationPipe` (`@nestjs/common`) with `@Body({ schema })` / `@Query({ schema })` / `@Param('id', { schema })` using Zod schemas from `@buywise/dtos/<module>` (use `z.stringbool()` for query booleans).                                                                                                                                                                                                                                                                                                                                                                                                          |
| **Rate Limiting**     | Mongo-backed shared limiter (`apiRateLimit` TTL collection via `RateLimitGuard` emitting `X-RateLimit-*` + `Retry-After`, plus Better Auth `rateLimit` `customRules` on `/api/auth/sign-in/email`, `/sign-up/email`, `/request-password-reset`):<br>• Shared default IP read bucket (`60 req/min` per IP) & privileged `300 req/min` (`EDITOR`/`ADMIN`)<br>• `POST /v1/research`: 5/hr per guest, 20/day per registered account _(Phase 3)_<br>• `POST /v1/products/resolve`: 10 req/min (`user` scope)<br>• `POST /v1/products/:id/refresh`: 10 req/min burst guard + canonical 1 per 6 hours per `productId` (`rl:product:<id>`) |
| **Freshness**         | All price responses include `observedAt` and `lastCheckedAt` so UI can show staleness warnings.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| **Merged Entities**   | `GET /v1/products/:idOrSlug` on a `MERGED` product returns `200` with `{ redirectTo: "/p/<newSlug>" }`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |

---

## 2. Better Auth Endpoints (`/api/auth/*`)

Handled natively by Better Auth `1.7.x` (`toNodeHandler(auth)`) with `@better-auth/mongo-adapter` (`admin` + `anonymous` plugins) and the configured Google social provider. Do not hand-write these routes; verify active schema via Better Auth's `openAPI()` plugin in dev.

| Group              | Method & Path (under `/api/auth`)                                                                                                                                                                                                                                                                                                                                                                                                                   |
| :----------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Session**        | `GET /get-session`, `POST /sign-out`, `POST /revoke-session`, `POST /revoke-other-sessions`, `POST /revoke-all-sessions`                                                                                                                                                                                                                                                                                                                            |
| **Anonymous**      | `POST /sign-in/anonymous`, `POST /delete-anonymous-user`                                                                                                                                                                                                                                                                                                                                                                                            |
| **Email/Password** | `POST /sign-up/email`, `POST /sign-in/email`, `GET /verify-email`, `POST /request-password-reset`, `POST /reset-password`                                                                                                                                                                                                                                                                                                                           |
| **Google OAuth**  | `POST /sign-in/social`, `GET /callback/google` (Google callback; requires configured server credentials and a registered redirect URI)                                                                                                                                                                                                                                                                                                             |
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
| `GET`  | `/v1/sources`          | `OPTIONAL` | Public source registry (`id`, `name`, `domain`, `type`, `countryCodes`, `status`) with optional `limit`/`cursor`.                                                                                    |

---

## 4. Product Details & Comparison (`/v1/products/*`, `/v1/compare`, `/v1/out/*`)

All product endpoints accept `country` (default from user preference, else `BD`) and `currency` (default `BDT`).

| Method | Endpoint                         | Auth       | Description                                                                                                                                                                                                                                                                                                                                                                                         |
| :----- | :------------------------------- | :--------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET`  | `/v1/products/:idOrSlug`         | `OPTIONAL` | Overview: brand, category, lifecycle, images, default variant, resolved `specs`, freshness, refresh state (or `{ redirectTo }` if merged).                                                                                                                                                                                                                                                          |
| `GET`  | `/v1/products/:id/variants`      | `OPTIONAL` | All variants with normalized option matrix.                                                                                                                                                                                                                                                                                                                                                         |
| `GET`  | `/v1/products/:id/listings`      | `OPTIONAL` | Seller offers (`:id` accepts 24-hex `ObjectId` or product slug). Query: `variantId`, `condition` (`NEW` \| `OPEN_BOX` \| `REFURBISHED` \| `USED` \| `NON_NEW`), `sellerType`, `country`, `sort` (`price` \| `total` \| `seller`). Returns `{ productId, items }` where each item includes `outPath` (`/v1/out/:listingId`), `flags`, `isAffiliate`, and `savingsVsNewMinor` (for non-`NEW` offers). |
| `GET`  | `/v1/products/:id/price-summary` | `OPTIONAL` | From `variantPriceSummary` (`:id` accepts `ObjectId` or slug). Query: `variantId?`, `country` (`BD`), `currency` (`BDT`), `condition` (`NEW`). Returns current lowest, all-time & `d30`/`d90`/`d365` stats, `changePct`, `PriceStatus` (or `null` when unavailable).                                                                                                                                |
| `GET`  | `/v1/products/:id/price-history` | `OPTIONAL` | Daily series from `priceDaily` (`:id` accepts `ObjectId` or slug). Query: `variantId?`, `country` (`BD`), `currency` (`BDT`), `condition` (`NEW`), `range` (`30d` \| `90d` \| `365d` \| `all`). Returns `{ variantId, country, currency, condition, range, points }`.                                                                                                                               |
| `GET`  | `/v1/products/:id/specs`         | `OPTIONAL` | Resolved specs snapshot (`:id` accepts `ObjectId` or slug; `?variantId=` merges `variant.specOverrides`), including `claimed` vs `measured` on conflicts. Returns `{ productId, specs }`.                                                                                                                                                                                                           |
| `GET`  | `/v1/products/:id/evidence`      | `OPTIONAL` | Underlying `ACTIVE` evidence records (`:id` accepts `ObjectId` or slug). Query: `subject`, `subjectKey`, `claimKind`, `variantId`, `limit`, `cursor`. Returns cursor-paginated `EvidenceDto` items.                                                                                                                                                                                                 |
| `GET`  | `/v1/products/:id/insight`       | `OPTIONAL` | Rating distribution, theme stats, pros/concerns summary, analyzed counts.                                                                                                                                                                                                                                                                                                                           |
| `GET`  | `/v1/products/:id/reviews`       | `OPTIONAL` | Paginated review excerpts (`kind`, `sentiment`, `themeKey`, `variantId`, `cursor`). Excerpts only (≤500 chars).                                                                                                                                                                                                                                                                                     |
| `GET`  | `/v1/products/:id/issues`        | `OPTIONAL` | _(Phase 2)_ Clustered recurring complaints with counts, prevalence %, confidence, and representative snippets.                                                                                                                                                                                                                                                                                      |
| `GET`  | `/v1/products/:id/community`     | `OPTIONAL` | _(Phase 2)_ Community posts labeled as community opinion.                                                                                                                                                                                                                                                                                                                                           |
| `GET`  | `/v1/products/:id/alternatives`  | `OPTIONAL` | Query: `type` (`successor` \| `alternative` \| `accessory` \| `bundle`), `pricePosition` (`cheaper` \| `similar` \| `premium`), `sameBrand`, `includeConditionAlternatives` (default `true`). Returns `productAlternatives` and `conditionAlternatives` (`OPEN_BOX` / `REFURBISHED` / `USED` listings with `savingsVsNewMinor` and `outPath`).                                                      |
| `GET`  | `/v1/products/:id/warranty`      | `OPTIONAL` | _(Phase 2)_ Warranty terms by country (`MANUFACTURER`, `OFFICIAL_DISTRIBUTOR`, `SELLER`).                                                                                                                                                                                                                                                                                                           |
| `GET`  | `/v1/products/:id/cost-items`    | `OPTIONAL` | _(Phase 2)_ Ownership cost items + computed total for `?horizonMonths=<n>` (or reason if incomplete).                                                                                                                                                                                                                                                                                               |
| `GET`  | `/v1/compare`                    | `OPTIONAL` | Compare up to 3 variants (`?variantIds=a,b,c&country=`). Normalized spec table, prices, ratings, issues, warranty. Resolves `MERGED` products/variants transparently instead of `404`. Never declares a single winner.                                                                                                                                                                              |
| `GET`  | `/v1/out/:listingId`             | `OPTIONAL` | Every user-clickable product/seller link routes here. Converts `canonicalUrl` via `source.affiliate.linkTemplate` when `source.affiliate.enabled` is true (or uses `outboundUrl`), falls back to `canonicalUrl`, validates `http(s)` scheme, and returns `302`. Sets no tracking cookies; stores no click logs.                                                                                     |

---

## 5. Entity Resolution & Refresh

| Method | Endpoint                   | Auth      | Description                                                                                                                                                                                                                                                                                               |
| :----- | :------------------------- | :-------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST` | `/v1/products/resolve`     | `SESSION` | Body: `{ input, inputType, country?, currency? }` (`PRODUCT_NAME`, `MODEL_NUMBER`, `URL`, `CATEGORY`). Matches catalog candidates or ingests a whitelisted `source.domain` URL (via `SafeFetcher` + JSON-LD parser) and returns `202 { status, productId?, variantId?, listingId?, jobId?, candidates }`. |
| `POST` | `/v1/products/:id/refresh` | `SESSION` | Claims atomic `product.refresh.lockedUntil` lease, queues `REFRESH_LISTING` job(s), and returns `202 { productId, state, lockedUntil, jobId? }`.                                                                                                                                                          |

---

## 6. AI Research & Follow-up (`/v1/research/*`)

| Method   | Endpoint                           | Auth      | Description                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| :------- | :--------------------------------- | :-------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST`   | `/v1/research`                     | `SESSION` | Body: `{ rawInput, inputType, mode, country, currency, productIds?, variantIds?, requirements? }`. Parses intent via Query AI (using attached `@`-mention IDs when provided); returns `200` for `isMetaHelp` queries (immediate `COMPLETED` capability overview with `META_HELP` notice and starter `followups`, zero quota charge) or `QUICK` mode when fresh cached data satisfies the query, or `202 { id, status?, clarifications? }` when queued. Ambiguous `NATURAL_LANGUAGE` queries with AI-decided `needsClarification` may return `status: "NEEDS_CLARIFICATION"` (max 1 skippable turn; does not consume quota until queued). |
| `POST`   | `/v1/research/:id/clarify`         | `SESSION` | Body: `{ answers?, skip? }`. Submits clarification answers (or skips) for a `NEEDS_CLARIFICATION` session, transitions to `QUEUED`, and starts research (consumes quota here).                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `POST`   | `/v1/research/:id/feedback`        | `SESSION` | Body: `{ productId, action: "NOT_INTERESTED" \| "MORE_LIKE_THIS" }`. Records user steering feedback on a candidate/alternative product and updates session recommendations.                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `GET`    | `/v1/research`                     | `SESSION` | Current user/guest research history (newest first).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `GET`    | `/v1/research/:id`                 | `SESSION` | Session status, `stages` progress, `intent`, `productIds`, `reportId` (owner only).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `POST`   | `/v1/research/:id/cancel`          | `SESSION` | Marks session `CANCELLED` and cancels queued jobs.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `GET`    | `/v1/research/:id/report`          | `SESSION` | Evidence-gated `researchReport` with `verdict`, typed `blocks` (v2), `notices`, `fit`, `priceSnapshot`, `sources`, and `staleAfter`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `POST`   | `/v1/research/:id/regenerate`      | `SESSION` | Rebuilds report from latest DB data. Counts against daily quota.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `GET`    | `/v1/research/:id/messages`        | `SESSION` | Follow-up Q&A history.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `POST`   | `/v1/research/:id/messages`        | `SESSION` | Body: `{ content, productIds?, variantIds? }`. Ask follow-up question grounded strictly in stored session evidence.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `POST`   | `/v1/research/:id/messages/stream` | `SESSION` | Body: `{ content, productIds?, variantIds? }`. Express SSE stream emitting `ResearchStreamEventDto` frames (`delta`, `done`, `error`) grounded in session evidence; persists `USER` and `ASSISTANT` messages (including optional `actionProposal`) before `done`.                                                                                                                                                                                                                                                                                                                                                                        |
| `POST`   | `/v1/research/:id/actions/confirm` | `SESSION` | Requires `Idempotency-Key`. Body: `{ messageId, actionId, preferencePatch?, actionOverrides? }`. Atomically confirms a `READY_TO_CONFIRM` conversational action (`403` for guests on account-only actions), saves `preferencePatch` first, and runs the deterministic backend service.                                                                                                                                                                                                                                                                                                                                                   |
| `POST`   | `/v1/research/:id/actions/cancel`  | `SESSION` | Body: `{ messageId, actionId }`. Marks a pending `NEEDS_INPUT` or `READY_TO_CONFIRM` conversational action `CANCELLED` without side effects.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `DELETE` | `/v1/research/:id`                 | `SESSION` | Hard delete session, report, and messages.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `GET`    | `/v1/research/share/:token`        | `PUBLIC`  | Returns read-only `researchReport` for a shared session. Only accessible when `researchSession.isShared = true`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `POST`   | `/v1/research/:id/share`           | `SESSION` | Sets `isShared: true` and generates `shareToken`. Returns `{ shareToken }`. Owner only.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `DELETE` | `/v1/research/:id/share`           | `SESSION` | Sets `isShared: false` and clears `shareToken`. Owner only.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |

---

## 7. User Data & Alerts (`/v1/me/*`) — Phase 2

Requires `ACCOUNT` auth (non-anonymous, email-verified).

| Method            | Endpoint                        | Auth      | Description                                                                                                                                                                                                                                                                  |
| :---------------- | :------------------------------ | :-------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET`, `PUT`      | `/v1/me/preferences`            | `ACCOUNT` | Read/update country, currency, locale, importance levels, preferred/avoided brands, notification channels. `GET` returns `200` with all fields `null` / `[]` if no preference document exists yet for the user — never `404`. `PUT` upserts.                                 |
| `GET`             | `/v1/me/saved`                  | `ACCOUNT` | List saved products with current price summary.                                                                                                                                                                                                                              |
| `POST`            | `/v1/me/saved`                  | `ACCOUNT` | Save variant: `{ variantId, country, notes?, tags?, preferredSellerIds?, tracking? }`.                                                                                                                                                                                       |
| `PATCH`, `DELETE` | `/v1/me/saved/:id`              | `ACCOUNT` | Update notes/tags/tracking or remove saved item.                                                                                                                                                                                                                             |
| `GET`             | `/v1/me/watchlist`              | `ACCOUNT` | Derived view: `savedProduct` where `tracking.enabled` + active alerts + recent price changes.                                                                                                                                                                                |
| `GET`             | `/v1/me/alerts`                 | `ACCOUNT` | List user's price alerts.                                                                                                                                                                                                                                                    |
| `POST`            | `/v1/me/alerts`                 | `ACCOUNT` | Create alert: `{ variantId, country, type, basis, targetPriceMinor?, percentDrop?, sellerIds?, conditions?, mode, cooldownHours, channels }`. Deduplicated by `ruleKey`. Rejects `PERCENT_DROP` with `400` if no active `currentLowest` / `baselinePriceMinor` is available. |
| `PATCH`, `DELETE` | `/v1/me/alerts/:id`             | `ACCOUNT` | Update or delete alert.                                                                                                                                                                                                                                                      |
| `POST`            | `/v1/me/alerts/:id/pause`       | `ACCOUNT` | Pause alert.                                                                                                                                                                                                                                                                 |
| `POST`            | `/v1/me/alerts/:id/resume`      | `ACCOUNT` | Resume paused alert.                                                                                                                                                                                                                                                         |
| `GET`             | `/v1/me/notifications`          | `ACCOUNT` | Paginated in-app notifications.                                                                                                                                                                                                                                              |
| `POST`            | `/v1/me/notifications/:id/read` | `ACCOUNT` | Mark one notification read.                                                                                                                                                                                                                                                  |
| `POST`            | `/v1/me/notifications/read-all` | `ACCOUNT` | Mark all notifications read.                                                                                                                                                                                                                                                 |

---

## 8. Admin & Moderation (`/v1/admin/*`)

| Method                 | Endpoint                                                       | Auth     | Description                                                                                                                                                                                                       |
| :--------------------- | :------------------------------------------------------------- | :------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST`, `PATCH`        | `/v1/admin/brands`, `/v1/admin/brands/:id`                     | `EDITOR` | Create/update brands.                                                                                                                                                                                             |
| `POST`, `PATCH`        | `/v1/admin/categories`, `/v1/admin/categories/:id`             | `EDITOR` | Create/update categories.                                                                                                                                                                                         |
| `POST`, `PATCH`        | `/v1/admin/spec-definitions`, `/v1/admin/spec-definitions/:id` | `EDITOR` | Create/update spec definitions.                                                                                                                                                                                   |
| `POST`, `PATCH`        | `/v1/admin/products`, `/v1/admin/products/:id`                 | `EDITOR` | Create/update/publish products.                                                                                                                                                                                   |
| `POST`                 | `/v1/admin/products/:id/merge`                                 | `EDITOR` | `{ intoId }`: merges duplicate products (`MERGED` status + `mergedIntoId`), repoints variants & identifiers, logs `PRODUCT_MERGE` audit. _(Downstream listings/saved/alerts repointing follows in later phases.)_ |
| `POST`, `PATCH`        | `/v1/admin/products/:id/variants`, `/v1/admin/variants/:id`    | `EDITOR` | Create/update variants.                                                                                                                                                                                           |
| `POST`                 | `/v1/admin/variants/:id/merge`                                 | `EDITOR` | Merge duplicate variants; logs audit.                                                                                                                                                                             |
| `POST`, `DELETE`       | `/v1/admin/products/:id/identifiers`                           | `EDITOR` | Add/remove `productIdentifier` rows.                                                                                                                                                                              |
| `GET`                  | `/v1/admin/listings`                                           | `EDITOR` | Review queue (default `match.state=NEEDS_REVIEW`).                                                                                                                                                                |
| `POST`                 | `/v1/admin/listings/:id/match`                                 | `EDITOR` | Confirm/reassign `variantId` (`CONFIRMED`).                                                                                                                                                                       |
| `POST`                 | `/v1/admin/listings/:id/reject`                                | `EDITOR` | Reject listing match (`REJECTED`).                                                                                                                                                                                |
| `POST`                 | `/v1/admin/listings/:id/block`, `.../unblock`                  | `EDITOR` | Set listing status `BLOCKED` / `ACTIVE`.                                                                                                                                                                          |
| `POST`                 | `/v1/admin/evidence/:id/retract`                               | `EDITOR` | Retract false evidence (`RETRACTED`); triggers spec re-resolution.                                                                                                                                                |
| `GET`                  | `/v1/admin/themes`                                             | `EDITOR` | List themes (e.g., `?status=DRAFT`).                                                                                                                                                                              |
| `POST`                 | `/v1/admin/themes/:id/approve`                                 | `EDITOR` | Approve AI-proposed review theme.                                                                                                                                                                                 |
| `POST`                 | `/v1/admin/issues/:id/dismiss`                                 | `EDITOR` | Dismiss false issue cluster.                                                                                                                                                                                      |
| `GET`, `POST`, `PATCH` | `/v1/admin/sources`, `/v1/admin/sources/:id`                   | `ADMIN`  | Manage source adapters & policies (creates/updates log `SOURCE_CREATE`/`SOURCE_UPDATE` audit).                                                                                                                    |
| `POST`                 | `/v1/admin/sources/:id/disable`                                | `ADMIN`  | Disable source (`status = DISABLED`) and log `SOURCE_DISABLE` audit.                                                                                                                                              |
| `POST`                 | `/v1/admin/sources/:id/run`                                    | `ADMIN`  | Queue manual ingestion job (`REFRESH_LISTING`) for an active source and return `202 { jobId, sourceId, status }` (`422` if `DISABLED` or `url` mismatches `source.domain`).                                       |
| `GET`                  | `/v1/admin/ingestion-runs`                                     | `ADMIN`  | Filter ingestion logs by `sourceId`, `status`, `kind` (cursor-paginated).                                                                                                                                         |
| `GET`                  | `/v1/admin/audit`                                              | `ADMIN`  | Filter `adminAuditLog` by target/actor.                                                                                                                                                                           |
| `GET`                  | `/v1/admin/metrics`                                            | `ADMIN`  | Research quality & system health metrics from MongoDB (evidence coverage %, stale %, failure rates, latency) — see PRD §7.                                                                                        |
| `GET`                  | `/v1/admin/storage`                                            | `ADMIN`  | Collection sizes against Atlas Free 0.5 GB budget.                                                                                                                                                                |

---

## 9. Internal Cron & Health (`/internal/*`, `/health`, `/ready`)

| Method | Endpoint                | Auth       | Description                                                                                                                                                                 |
| :----- | :---------------------- | :--------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST` | `/internal/jobs/tick`   | `INTERNAL` | Reclaims expired job leases, reaps stale research sessions, claims due `job` rows atomically, and dispatches `REFRESH_LISTING`, `ROLLUP_PRICES`, `RESEARCH_STAGE`, and `EVALUATE_ALERTS` work within a 35s budget. Returns reclaimed, reaped session, processed, failed, skipped, retry, duration, outcome, and optional request ID fields. |
| `POST` | `/internal/jobs/daily`  | `INTERNAL` | Checks the Atlas M0 storage ceiling. If allowed, runs the daily price rollup. Returns `variantsProcessed`, duration, outcome, retry count, skipped work, and optional request ID fields. |
| `GET`  | `/health`               | `PUBLIC`   | Liveness probe (`{ status: 'ok', timestamp }`, no DB call).                                                                                                                 |
| `GET`  | `/ready`                | `PUBLIC`   | Readiness probe (pings MongoDB connection; returns `200 { status: 'ready', timestamp }` or `503` when DB unavailable/shutting down).                                        |

Internal routes accept a matching `x-internal-secret` header or Bearer
credential backed by `INTERNAL_JOB_SECRET`. Missing or invalid credentials
reject the request and execute no job work.

Tick outcomes are `SUCCESS`, `NO_WORK`, `PARTIAL`, `FAILURE`, or `SKIPPED`.
Daily outcomes are `SUCCESS` or `SKIPPED` when the storage ceiling is reached.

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

All error responses use the `HttpExceptionFilter` `{ error: { ... } }` envelope with `ErrorCode` values defined in `@buywise/dtos` (`error-codes.ts`):

**Validation Error (`400 Bad Request`)**

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Validation failed",
    "statusCode": 400,
    "path": "/v1/admin/sources",
    "timestamp": "2026-12-01T00:00:00.000Z"
  }
}
```

**Unauthenticated (`401 Unauthorized`)**

```json
{
  "error": {
    "code": "UNAUTHORIZED",
    "message": "Authentication required",
    "statusCode": 401,
    "path": "/v1/admin/sources",
    "timestamp": "2026-12-01T00:00:00.000Z"
  }
}
```

**Forbidden (`403 Forbidden`)**

```json
{
  "error": {
    "code": "FORBIDDEN",
    "message": "Insufficient permissions",
    "statusCode": 403,
    "path": "/v1/admin/sources",
    "timestamp": "2026-12-01T00:00:00.000Z"
  }
}
```

**Not Found (`404 Not Found`)**

```json
{
  "error": {
    "code": "NOT_FOUND",
    "message": "Product not found",
    "statusCode": 404,
    "path": "/v1/products/unknown",
    "timestamp": "2026-12-01T00:00:00.000Z"
  }
}
```

**Conflict / Duplicate (`409 Conflict`)**

```json
{
  "error": {
    "code": "CONFLICT",
    "message": "Source with key \"daraz-bd\" already exists",
    "statusCode": 409,
    "path": "/v1/admin/sources",
    "timestamp": "2026-12-01T00:00:00.000Z"
  }
}
```

**Rate Limited / Quota Exceeded (`429 Too Many Requests`)**

```json
{
  "error": {
    "code": "AI_QUOTA_EXCEEDED",
    "message": "Daily research limit reached (20/day)",
    "statusCode": 429,
    "path": "/v1/research",
    "timestamp": "2026-12-01T00:00:00.000Z"
  }
}
```

**Upstream AI Error (`502 Bad Gateway` / `503 Service Unavailable`)**

```json
{
  "error": {
    "code": "AI_PROVIDER_ERROR",
    "message": "Embedding provider is unavailable",
    "statusCode": 503,
    "path": "/v1/research",
    "timestamp": "2026-12-01T00:00:00.000Z"
  }
}
```
