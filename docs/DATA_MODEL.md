# BuyWise — MongoDB Database Design (v1)

Target: MongoDB 8.0 (Atlas Free M0 or replica set, `mongodb` driver 7.9.x) · Better Auth 1.7.x (`1.7.28`) with `@better-auth/mongo-adapter` · Node.js 24.x / TypeScript / NestJS 12.6.x.

Everything here comes from the PRD, re-checked against it. Where the design diverges from the original plan, section 0 says what and why.

---

## 0. Design decisions (deviations from original plan)

| Original plan                                                                                                     | This design                                                                                                                                                                                                                                                                            | Why                                                                                                         |
| ----------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `Specification`, `SpecificationValue`, `ResearchSource` entities                                                  | Spec observations are `evidence` rows with `subject = SPECIFICATION`. The resolved value is a snapshot on `product.specs`. `ResearchSource` is dropped; reports cite `evidence` directly.                                                                                              | One provenance mechanism instead of three. Conflicts (manufacturer 30h vs measured 27h) fall out naturally. |
| `PREDECESSOR`, `CHEAPER_ALTERNATIVE`, `PREMIUM_ALTERNATIVE`, `COMPETITOR`, `VARIANT`, `BUNDLE` relationship types | `productRelationship.type` is only `SUCCESSOR`, `ALTERNATIVE`, `ACCESSORY`, `BUNDLE_CONTAINS`. Predecessor is the reverse of successor. Cheaper/similar/premium is a computed `pricePosition`. Competitor is an alternative with a different brand. Variants live in `productVariant`. | Stored "cheaper" labels go stale the day a price changes. Inverse rows drift apart.                         |
| `Watchlist` entity                                                                                                | Not a collection. A watchlist is `savedProduct` where `tracking.enabled`, plus `priceAlert`.                                                                                                                                                                                           | Same data, no sync problem.                                                                                 |
| Product, then maybe variant                                                                                       | Every product has at least one variant. A product with no options gets one default variant. Listings, alerts and saved items always point at a variant.                                                                                                                                | Prices only make sense per variant. Removes "variant is null" branches everywhere.                          |
| Guest research without login                                                                                      | Better Auth `anonymous` plugin. Guests are real users with `isAnonymous = true`.                                                                                                                                                                                                       | No second ownership model. On sign-up Better Auth hands you both users so you can move their data.          |
| Prices as plain rows                                                                                              | Standard collection (`priceObservation`) with 12-month TTL (Atlas M0 safe; optional time-series on dedicated), integer minor units, daily rollup, per-variant summary.                                                                                                                 | History grows fastest. Charts and "price status" must be cheap.                                             |
| `ReviewMention` entity                                                                                            | Embedded in `review.analysis.mentions` and `communityPost.analysis.mentions`.                                                                                                                                                                                                          | Bounded per review, always read with it. Multikey index handles theme queries.                              |
| Embeddings (implicit)                                                                                             | Separate `embedding` collection.                                                                                                                                                                                                                                                       | Vectors are large, and the provider must stay replaceable (PRD §4).                                         |

---

## 1. Better Auth integration

### 1.1 Setup

- Package: `@better-auth/mongo-adapter` (separate from `better-auth`).
- Plugins: `admin`, `anonymous`. Nothing else. No `organization` plugin: BuyWise is single-tenant.
- **Do not create or migrate the auth collections yourself.** The adapter needs no schema generation or migration. It creates its own unique and plain indexes (e.g. `user_email_uidx`, `session_userId_idx`) in the background when the auth instance starts.
- Pass `client` to `mongodbAdapter` so Better Auth uses transactions. That needs a replica set or sharded cluster (Atlas qualifies). Without `client` it runs without transactions and a failed multi-step write can leave partial state.
- With transactions on, a `before` hook can run more than once on a write conflict. Send emails and call other services only from `after` hooks.
- Set `advanced.database.joins: true`. The adapter supports it and it speeds up `get-session` and similar endpoints.

```ts
// apps/api/src/infra/auth/auth.instance.ts — zero-cost Mongo-only Better Auth config
import { betterAuth } from "better-auth"
import { mongodbAdapter } from "better-auth/adapters/mongodb"
import { admin } from "better-auth/plugins/admin"
import { adminAc, userAc } from "better-auth/plugins/admin/access"
import { anonymous } from "better-auth/plugins/anonymous"

export const auth = betterAuth({
  database: mongodbAdapter(db, { client }),
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: isProduction,
    revokeSessionsOnPasswordReset: true,
  },
  emailVerification: {
    sendOnSignUp: true,
    sendOnSignIn: true,
    autoSignInAfterVerification: true,
  },
  session: {
    cookieCache: { enabled: true, maxAge: 60, strategy: "compact" },
  },
  account: { encryptOAuthTokens: true },
  rateLimit: {
    enabled: env.NODE_ENV !== "test",
    storage: "database", // creates `rateLimit` collection
    customRules: {
      "/sign-in/email": { window: 60, max: 5 },
      "/sign-up/email": { window: 60, max: 3 },
      "/request-password-reset": { window: 60, max: 3 },
    },
  },
  user: { deleteUser: { enabled: true } },
  plugins: [
    anonymous({ emailDomainName: "anonymous.buywise.invalid" }), // `onLinkAccount` hook planned for Phase 2/3 user data migration
    admin({
      defaultRole: "user",
      adminRoles: ["admin"],
      roles: { user: userAc, editor: userAc, admin: adminAc },
    }),
  ],
})
```

Notes on the choices:

- Sessions stay in MongoDB (Better Auth's default); `cookieCache` (`maxAge: 60s`) avoids DB reads on routine `getSession` calls.
- Because `cookieCache` can cache a session briefly across devices, `AuthGuard` passes `query: { disableCookieCache: true }` on all `@Roles(...)` routes and explicitly rejects active `banned` accounts with `403` so role changes, bans, and revocations take effect immediately.
- Rate limiting reads proxy headers via `advanced.ipAddress.ipAddressHeaders` (`["x-forwarded-for", "x-real-ip"]`, `ipv6Subnet: 64`).
- `account.encryptOAuthTokens: true` encrypts stored OAuth tokens when OAuth providers are enabled.

### 1.2 Collections Better Auth owns

| Collection     | Fields (from the docs)                                                                                                                                                                                                                           |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `user`         | `id`, `name`, `email` (unique), `emailVerified`, `image?`, `createdAt`, `updatedAt`. Admin plugin adds `role?`, `banned?`, `banReason?`, `banExpires?`. Anonymous plugin adds `isAnonymous?`.                                                    |
| `session`      | `id`, `userId`, `token` (unique), `expiresAt`, `ipAddress?`, `userAgent?`, `createdAt`, `updatedAt`. Admin plugin adds `impersonatedBy?`.                                                                                                        |
| `account`      | `id`, `userId`, `accountId`, `providerId`, `accessToken?`, `refreshToken?`, `accessTokenExpiresAt?`, `refreshTokenExpiresAt?`, `scope?`, `idToken?`, `password?`, `createdAt`, `updatedAt`. Credential accounts use `providerId = "credential"`. |
| `verification` | `id`, `identifier`, `value`, `expiresAt`, `createdAt`, `updatedAt`.                                                                                                                                                                              |
| `rateLimit`    | `id`, `key` (unique string, e.g. `${ip}\|${path}`), `count` (integer), `lastRequest` (bigint epoch ms / timestamp). Owned by Better Auth. Cleaned up by the `daily` job (rows > 1 day old).                                                      |

> **Application rate limiting (`apiRateLimit`):** API-level throttling (`RateLimitGuard` / `@RateLimit()`) writes to a separate `apiRateLimit` collection (`{ _id, bucketKey, count, expiresAt }`, unique `bucketKey`, TTL `expiresAt` with `expireAfterSeconds: 0`) so Better Auth's own `rateLimit` collection schema and indexes stay completely untouched.

Don't add BuyWise fields to `user`. Profile and preferences go in `userPreference` (section 4.20). That keeps auth upgrades and exports clean.

Extra indexes I'd add on these (the adapter does not create them). Before adding the TTL indexes, confirm in `mongosh` that `expiresAt` is stored as a BSON Date:

```js
db.session.createIndex(
  { expiresAt: 1 },
  { expireAfterSeconds: 0, name: "session_expiresAt_ttl" }
)
db.verification.createIndex(
  { expiresAt: 1 },
  { expireAfterSeconds: 0, name: "verification_expiresAt_ttl" }
)
db.account.createIndex(
  { providerId: 1, accountId: 1 },
  { unique: true, name: "account_provider_accountId_uidx" }
)
db.user.createIndex(
  { isAnonymous: 1, createdAt: 1 },
  { name: "user_anonymous_createdAt_idx" }
)
```

### 1.3 The user id rule

Every `userId` in BuyWise collections is a **string**: the value of `session.user.id`. Never `$lookup` into auth collections; fetch users through Better Auth. That makes you independent of how the adapter stores `_id` internally.

### 1.4 Roles and access control

Better Auth stores `role` as a string (multiple roles are comma-joined). Roles:

| Role     | Can                                                                                      |
| -------- | ---------------------------------------------------------------------------------------- |
| `user`   | Default. Own data only.                                                                  |
| `editor` | Resolve match reviews, merge products, edit catalog, approve themes. No user management. |
| `admin`  | Everything, including source management and user ban/impersonation.                      |

```ts
import { createAccessControl } from "better-auth/plugins/access"
import { defaultStatements, adminAc } from "better-auth/plugins/admin/access"

const statement = {
  ...defaultStatements,
  catalog: [
    "edit",
    "merge",
    "review-match",
    "approve-theme",
    "retract-evidence",
  ],
  source: ["create", "update", "disable"],
} as const

export const ac = createAccessControl(statement)
export const user = ac.newRole({ catalog: [], source: [] })
export const editor = ac.newRole({
  catalog: [
    "edit",
    "merge",
    "review-match",
    "approve-theme",
    "retract-evidence",
  ],
  source: [],
})
export const admin = ac.newRole({
  ...adminAc.statements,
  catalog: [
    "edit",
    "merge",
    "review-match",
    "approve-theme",
    "retract-evidence",
  ],
  source: ["create", "update", "disable"],
})
```

Pass `ac` and `roles` to both the server `admin()` and client `adminClient()` plugins. Create the first admin with `npx auth@latest create-admin`.

### 1.5 Anonymous users: link and cleanup

When an anonymous user signs up or signs in with a real method, `onLinkAccount({ anonymousUser, newUser })` fires and the anonymous user is deleted by default. Run this inside a Mongo transaction:

| Collection                                             | Merge rule                                                                                                 |
| ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| `researchSession`, `researchMessage`, `researchReport` | `updateMany` `userId: anon → new`.                                                                         |
| `savedProduct`                                         | Delete the anonymous rows that collide with the new user's `(variantId, country)`, then reassign the rest. |
| `priceAlert`                                           | Anonymous users can't create alerts (rule below), so nothing to move.                                      |
| `userPreference`                                       | If the new user has one, keep theirs and delete the anonymous one. Otherwise reassign.                     |

Rules:

- Alerts and notifications require a non-anonymous, email-verified user.
- A daily job deletes anonymous users with no session activity for 30 days, together with their research data. Use `user_anonymous_createdAt_idx` to find them.
- If the user has two-factor pending, Better Auth does not link and keeps the anonymous user. Don't assume `onLinkAccount` ran.

### 1.6 Account deletion

`user.deleteUser.enabled = true`, with `sendDeleteAccountVerification` (required for OAuth-only users). In `afterDelete`, enqueue `purgeUserData(userId)`, an idempotent job that deletes: `userPreference`, `savedProduct`, `priceAlert`, `notification`, `researchSession`, `researchMessage`, `researchReport`, and defensively any remaining `session`, `account`, `verification` rows for that `userId`. MongoDB doesn't cascade.

---

## 2. Conventions

| Topic            | Rule                                                                                                                                                                                                                                                                                                                      |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Collection names | camelCase singular, matching Better Auth (`user`, `session`): `product`, `productVariant`, `priceObservation`.                                                                                                                                                                                                            |
| `_id`            | `ObjectId` in every BuyWise collection.                                                                                                                                                                                                                                                                                   |
| Foreign keys     | `ObjectId`, except `userId` (string, see 1.3).                                                                                                                                                                                                                                                                            |
| Timestamps       | `Date` in UTC. `createdAt` and `updatedAt` on every collection except time-series.                                                                                                                                                                                                                                        |
| Money            | Integer minor units (`priceMinor`, Int64) plus ISO 4217 `currency`. No floats. Exponents (BDT 2, JPY 0, KWD 3) live in code. No stored FX conversion; compare within one currency.                                                                                                                                        |
| Country          | ISO 3166-1 alpha-2, uppercase (`BD`, `US`). Empty array on a source means global.                                                                                                                                                                                                                                         |
| Language         | ISO 639-1 lowercase.                                                                                                                                                                                                                                                                                                      |
| Enums            | Strings, `UPPER_SNAKE`, defined in `@buywise/dtos` (Zod), validated by Mongoose schemas and `StandardSchemaValidationPipe`. Exception: Better Auth roles are lowercase.                                                                                                                                                   |
| Mapper rule      | Every repository passes raw Mongoose/BSON docs and subdocuments through `*.mapper.ts` into plain DTO objects so `ObjectId`, `Date`, and Mongoose document state never leak outside `repositories/`. Domain layers pass ISO 8601 strings; repositories construct `Date` and `ObjectId` values at the persistence boundary. |
| Deletion         | Catalog data: `status` (`ARCHIVED` / `MERGED`), never hard delete. User data: hard delete.                                                                                                                                                                                                                                |
| Merges           | A merged entity keeps its row with `status = MERGED` and `mergedIntoId`, so old URLs, saved items and alerts resolve via redirect.                                                                                                                                                                                        |
| Derived data     | Marked **derived** below. It can always be rebuilt from source collections. Never treat it as the source of truth.                                                                                                                                                                                                        |
| Untrusted text   | `review.text`, `communityPost.text`, `listing.title`, `evidence.claim` come from the web. Store them as data only and never concatenate them into system prompts.                                                                                                                                                         |
| Bounded arrays   | Every embedded array has a cap (table in section 6). Unbounded things get their own collection.                                                                                                                                                                                                                           |
| Search           | Text index on `product.searchText` for MVP. If you're on Atlas, use Atlas Search for products and Atlas Vector Search on `embedding.vector`.                                                                                                                                                                              |

---

## 3. Enums

```ts
// ── Shared ─────────────────────────────────────────
RecordStatus = DRAFT | ACTIVE | MERGED | ARCHIVED
LifecycleStage = UPCOMING | CURRENT | SUPERSEDED | DISCONTINUED | UNKNOWN
DatePrecision = YEAR | MONTH | DAY
RefreshState = IDLE | QUEUED | RUNNING | FAILED
ImageRights = PERMITTED | LINK_ONLY | RESTRICTED
ConfidenceLevel = LOW | MEDIUM | HIGH
ImportanceLevel = LOW | MEDIUM | HIGH

// ── Identity ───────────────────────────────────────
IdentifierType = GTIN | MPN | MODEL_NUMBER | SKU | MARKETPLACE_ID
//  GTIN covers UPC and EAN: normalize to GTIN-14 (zero-padded), keep the original in `originalFormat`.
//  Scope key: GLOBAL (GTIN) | BRAND:<id> (MPN, MODEL_NUMBER) | SOURCE:<id> (SKU, MARKETPLACE_ID, ASIN).

// ── Sources & sellers ──────────────────────────────
SourceType =
  MANUFACTURER |
  OFFICIAL_RETAILER |
  RETAILER |
  MARKETPLACE |
  PROFESSIONAL_REVIEW |
  CUSTOMER_REVIEW |
  COMMUNITY |
  OTHER
SourceStatus = ACTIVE | PAUSED | DEGRADED | DISABLED
SourceCapability =
  SEARCH | PRODUCT | LISTINGS | REVIEWS | AVAILABILITY | METADATA
IngestionMethod =
  OFFICIAL_API | STRUCTURED_FEED | WEB_PAGE | ALLOWED_CRAWLER | MANUAL
SellerType =
  MANUFACTURER_STORE |
  OFFICIAL_RETAILER |
  AUTHORIZED_RETAILER |
  RETAILER |
  MARKETPLACE_SELLER |
  REFURBISHER |
  UNKNOWN

// ── Listings & prices ──────────────────────────────
Condition = NEW | OPEN_BOX | REFURBISHED | USED | UNKNOWN
Availability =
  IN_STOCK |
  LOW_STOCK |
  OUT_OF_STOCK |
  PREORDER |
  BACKORDER |
  DISCONTINUED |
  UNKNOWN
ListingStatus = ACTIVE | STALE | REMOVED | BLOCKED
MatchResult =
  SAME_PRODUCT |
  DIFFERENT_VARIANT |
  DIFFERENT_GENERATION |
  BUNDLE |
  REFURBISHED_OR_USED |
  INSUFFICIENT_INFO
MatchState = AUTO_ACCEPTED | NEEDS_REVIEW | CONFIRMED | REJECTED | UNMATCHED
MatchMethod =
  IDENTIFIER_EXACT |
  MODEL_NUMBER |
  SOURCE_DECLARED |
  TITLE_SIMILARITY |
  SPEC_SIMILARITY |
  LLM_ASSISTED |
  MANUAL
ListingFlag =
  UNUSUALLY_LOW_PRICE |
  UNUSUALLY_HIGH_PRICE |
  SPEC_MISMATCH |
  VARIANT_MISMATCH |
  REGION_MISMATCH |
  SELLER_IDENTITY_UNCLEAR |
  USED_OR_REFURBISHED |
  MISSING_WARRANTY |
  ABNORMAL_LISTING_DATA |
  PRICE_PARSE_ANOMALY
FlagSeverity = INFO | WARNING
WarrantyProvider = MANUFACTURER | OFFICIAL_DISTRIBUTOR | SELLER | NONE | UNKNOWN
PriceBasis = ITEM_PRICE | ESTIMATED_TOTAL
PriceStatus =
  AT_HISTORICAL_LOW | NEAR_LOW | TYPICAL | ABOVE_TYPICAL | INSUFFICIENT_DATA
PricePosition = CHEAPER | SIMILAR | PREMIUM | UNKNOWN

// ── Evidence & specs ───────────────────────────────
EvidenceSubject =
  SPECIFICATION |
  PRICE |
  AVAILABILITY |
  WARRANTY |
  LIFECYCLE |
  FEATURE |
  REVIEW_THEME |
  ISSUE |
  TOTAL_COST |
  IDENTITY |
  RELATIONSHIP |
  SELLER
ClaimKind =
  SOURCE_CLAIM |
  INDEPENDENT_MEASUREMENT |
  USER_OPINION |
  COMMUNITY_OPINION |
  SYSTEM_OBSERVATION |
  AI_DERIVED
EvidenceStatus = ACTIVE | SUPERSEDED | DISPUTED | RETRACTED
ExtractionMethod = STRUCTURED_FEED | PARSER | LLM | MANUAL
SpecValueType = NUMBER | TEXT | BOOLEAN | ENUM | RANGE | LIST_TEXT
SpecDirection = HIGHER_BETTER | LOWER_BETTER | NEUTRAL | MATCH_REQUIRED
SpecResolutionStatus = VERIFIED | SINGLE_SOURCE | CONFLICTING | UNVERIFIED
UnitDimension =
  LENGTH |
  AREA |
  VOLUME |
  MASS |
  TIME |
  POWER |
  ENERGY |
  CHARGE |
  VOLTAGE |
  CURRENT |
  FREQUENCY |
  DATA_SIZE |
  DATA_RATE |
  TEMPERATURE |
  PRESSURE |
  LUMINANCE |
  SOUND_LEVEL |
  RESOLUTION |
  PERCENT |
  COUNT |
  NONE

// ── Reviews, community, insight ────────────────────
ReviewKind = CUSTOMER | PROFESSIONAL
Sentiment = POSITIVE | NEGATIVE | MIXED | NEUTRAL
ContentStatus = ACTIVE | DUPLICATE | HIDDEN | REMOVED_AT_SOURCE // review + communityPost
CommunityPostType = POST | COMMENT
IssueSeverity = MINOR | MODERATE | MAJOR
IssueStatus = ACTIVE | MONITORING | DISMISSED
IssueRefType = REVIEW | COMMUNITY_POST
InsightChannel = CUSTOMER | PROFESSIONAL | COMMUNITY

// ── Relationships, cost, vectors ───────────────────
RelationType = SUCCESSOR | ALTERNATIVE | ACCESSORY | BUNDLE_CONTAINS
RelationOrigin = MANUFACTURER_DECLARED | EDITORIAL | ALGORITHM | MANUAL
RelationStatus = ACTIVE | STALE | REJECTED
CostKind =
  ACCESSORY |
  SUBSCRIPTION |
  MAINTENANCE |
  CONSUMABLE |
  REPLACEMENT_PART |
  ENERGY |
  INSTALLATION
CostRecurrence = ONE_TIME | MONTHLY | YEARLY | PER_USE | PER_REPLACEMENT_CYCLE
EmbeddingOwnerType = PRODUCT // REVIEW and COMMUNITY_POST deferred to stay within 0.5 GB Atlas M0 budget

// ── Users, alerts, notifications ───────────────────
PremiumPreference = VALUE_FOCUSED | BALANCED | PREMIUM_FOCUSED
NotificationChannel = EMAIL | WEB_PUSH | IN_APP
NotificationType =
  PRICE_TARGET_REACHED |
  PRICE_DROP |
  BACK_IN_STOCK |
  PRODUCT_DISCONTINUED |
  SUCCESSOR_RELEASED |
  RESEARCH_COMPLETED |
  SYSTEM
DeliveryStatus = PENDING | SENT | FAILED | SKIPPED
AlertType = TARGET_PRICE | PERCENT_DROP | BACK_IN_STOCK
AlertMode = ONCE | REPEATING
AlertStatus = ACTIVE | TRIGGERED | PAUSED | EXPIRED | DISABLED
AlertStatusReason =
  TARGET_REACHED |
  USER_PAUSED |
  EXPIRED |
  VARIANT_MERGED |
  PRODUCT_DISCONTINUED |
  DELIVERY_FAILING

// ── Research ───────────────────────────────────────
ResearchMode = QUICK | PRODUCT | COMPARE | REQUIREMENTS | ALTERNATIVES | DEEP
QueryInputType =
  PRODUCT_NAME | MODEL_NUMBER | URL | NATURAL_LANGUAGE | CATEGORY | IMAGE // IMAGE: Phase 3 only — do not implement in MVP or Phase 2
ResearchStatus =
  NEEDS_CLARIFICATION |
  QUEUED |
  RUNNING |
  PARTIAL |
  COMPLETED |
  FAILED |
  CANCELLED
ResearchStage =
  IDENTIFY_PRODUCT |
  FIND_SELLERS |
  COLLECT_PRICES |
  COLLECT_SPECS |
  COLLECT_REVIEWS |
  COLLECT_COMMUNITY |
  FIND_ALTERNATIVES |
  ANALYZE |
  BUILD_REPORT
StageStatus = PENDING | RUNNING | DONE | SKIPPED | FAILED
RequirementType = HARD_CONSTRAINT | SOFT_PREFERENCE | EXCLUSION
MessageRole = USER | ASSISTANT
ClaimSupport = SUPPORTED | PARTIAL | UNVERIFIED
ReportVerdict =
  BUY_NOW | WAIT | DEPENDS | CONSIDER_ALTERNATIVES | INSUFFICIENT_DATA
NoticeCode =
  PRICES_UNDATED |
  NO_LOCAL_LISTINGS |
  HARD_CONSTRAINT_UNVERIFIED |
  PRICE_RISE |
  STALE_DATA |
  SOURCE_SKIPPED |
  LISTING_NEEDS_REVIEW |
  THIN_EVIDENCE |
  VARIANT_UNCLEAR |
  SOURCE_PARTIAL |
  OUT_OF_SCOPE |
  CANNOT_PREDICT |
  CANNOT_VERIFY
ImportChannel = OFFICIAL_DISTRIBUTOR | UNOFFICIAL_IMPORT | UNKNOWN
SourceMonetization = NONE | AFFILIATE | SPONSORED | UNKNOWN
FeedbackAction = NOT_INTERESTED | MORE_LIKE_THIS
ReportSectionKey =
  EXECUTIVE_SUMMARY |
  PRODUCT_OVERVIEW |
  CURRENT_PRICES |
  PRICE_HISTORY |
  SELLERS |
  SPECIFICATIONS |
  CUSTOMER_FEEDBACK |
  PROFESSIONAL_REVIEWS |
  COMMUNITY_FEEDBACK |
  RECURRING_ISSUES |
  ALTERNATIVES |
  WARRANTY |
  TOTAL_COST |
  USER_ANALYSIS |
  SOURCES

// ── Operations ─────────────────────────────────────
RunKind =
  SEARCH | PRODUCT_REFRESH | LISTING_REFRESH | REVIEW_INGEST | COMMUNITY_INGEST
RunTrigger = SCHEDULED | USER_RESEARCH | TRACKED_PRODUCT | MANUAL
RunStatus = QUEUED | RUNNING | SUCCEEDED | PARTIAL | FAILED | CANCELLED
IngestionErrorCode =
  FETCH_FAILED |
  BLOCKED |
  RATE_LIMITED |
  TIMEOUT |
  PARSE_FAILED |
  VALIDATION_FAILED |
  MATCH_FAILED |
  AI_FAILED
AdminAction =
  PRODUCT_MERGE |
  VARIANT_MERGE |
  LISTING_REMATCH |
  LISTING_BLOCK |
  LISTING_UNBLOCK |
  EVIDENCE_RETRACT |
  THEME_APPROVE |
  ISSUE_DISMISS |
  SOURCE_CREATE |
  SOURCE_UPDATE |
  SOURCE_DISABLE |
  CATALOG_EDIT |
  USER_BAN |
  USER_UNBAN |
  USER_ROLE_CHANGE
JobType =
  REFRESH_LISTING |
  INGEST_REVIEWS |
  RESEARCH_STAGE |
  EVALUATE_ALERTS |
  SEND_NOTIFICATION |
  ROLLUP_PRICES |
  RECOMPUTE_SUMMARY |
  PURGE_USER |
  CLEANUP |
  REANALYZE
JobStatus = QUEUED | RUNNING | SUCCEEDED | FAILED | DEAD
AuditTargetType =
  PRODUCT |
  VARIANT |
  BRAND |
  CATEGORY |
  LISTING |
  SELLER |
  SOURCE |
  EVIDENCE |
  THEME |
  ISSUE_CLUSTER |
  USER

// ── Better Auth (lowercase by Better Auth convention) ──
UserRole = "user" | "editor" | "admin"
```

**Open lists (data, not enums):** these are rows or strings so you can add values without a deploy.

- Spec keys → `specDefinition.key` (e.g. `battery_life_hours`, `weight_kg`).
- Variant option keys → `category.variantOptionKeys`. Seed values: `color`, `storage`, `ram`, `size`, `capacity`, `region`, `connectivity`, `material`, `bundle`.
- Review themes → `reviewTheme.key`. Global seed: `comfort`, `battery`, `performance`, `durability`, `software`, `customer_support`, `build_quality`, `value`, `usability`, `design`, `portability`, `connectivity`, `noise`, `thermals`, `display`, `audio`, `camera`, `shipping`, `warranty_service`. Category-specific ones set `categoryIds`.

---

## 4. Collections

Shared embedded types used below:

```ts
type Minor = number // Int64 minor units
interface Image {
  url: string
  storageKey?: string
  sourceId?: ObjectId
  width?: number
  height?: number
  isPrimary: boolean
  alt?: string
  rights: ImageRights
}
interface ModelInfo {
  provider: string
  model: string
  promptVersion: string
}
interface ResolvedSpec {
  key: string
  valueType: SpecValueType
  valueNumber?: number
  valueText?: string
  valueBool?: boolean
  valueMin?: number
  valueMax?: number
  unit?: string // canonical unit from specDefinition
  display: string // formatted for UI, e.g. "30 h"
  status: SpecResolutionStatus
  claimed?: SpecValue
  measured?: SpecValue // filled when status = CONFLICTING (or both exist)
  evidenceIds: ObjectId[] // max 10
  resolvedAt: Date
}
type SpecValue = {
  valueNumber?: number
  valueText?: string
  valueBool?: boolean
  unit?: string
}
```

### 4.1 `brand`

```ts
{ _id, name, normalizedName, slug,            // slug unique, kept after merge
  aliases: string[], websiteUrl?, logo?: Image,
  status: RecordStatus, mergedIntoId?: ObjectId,
  createdAt, updatedAt }
```

Indexes: `{slug:1}` unique · `{normalizedName:1}` · `{aliases:1}`

### 4.2 `category`

```ts
{ _id, name, slug, parentId?: ObjectId, ancestorIds: ObjectId[], depth: number, path: string,  // "electronics/laptops"
  isLeaf: boolean,                      // products attach to leaf categories only
  variantOptionKeys: string[],          // which option keys variants of this category may use
  defaultComparisonKeys: string[],      // spec keys shown first on comparison
  sortOrder: number, status: RecordStatus, createdAt, updatedAt }
```

Indexes: `{slug:1}` unique · `{parentId:1}` · `{ancestorIds:1}` · `{path:1}`

### 4.3 `specDefinition`

Defines each spec once: unit, comparison direction, filter behaviour. This is what lets the system normalize `5000 mAh` vs `4,800 mAh` and say which is better.

```ts
{ _id, key, label, group: string,        // group: "Battery", "Display"
  categoryId: ObjectId | null,          // null = applies to every category; a category inherits from its ancestors
  valueType: SpecValueType, unitDimension: UnitDimension,
  canonicalUnit?: string, allowedUnits: string[],   // conversions to canonicalUnit live in code
  enumValues?: string[],
  direction: SpecDirection, isComparable: boolean, isFilterable: boolean, displayOrder: number,
  description?: string, status: RecordStatus, createdAt, updatedAt }
```

Indexes: `{categoryId:1, key:1}` unique · `{categoryId:1, displayOrder:1}`

### 4.4 `product`

The canonical model-level product ("Sony WH-1000XM5"). Options like color or storage live in variants.

```ts
{ _id, brandId, categoryId,
  name, normalizedName, slug, aliases: string[],      // aliases: "XM5", "WH1000XM5"
  searchText: string,                                  // brand + name + model + aliases, for text index
  modelNumber?: string, seriesName?: string, generation?: { label?: string; number?: number },
  description?: string,                                // our own short text, never copied marketing copy
  lifecycle: { stage: LifecycleStage; releasedAt?: Date; releasedAtPrecision?: DatePrecision; discontinuedAt?: Date },
  officialUrl?: string, images: Image[],
  specs: ResolvedSpec[],                               // DERIVED: shared specs; variants override via specOverrides
  defaultVariantId: ObjectId, variantCount: number,
  freshness: { specsAt?, listingsAt?, reviewsAt?, communityAt?, alternativesAt?, insightAt? : Date },
  refresh: { state: RefreshState; lockedUntil?: Date; lastRequestedAt?: Date; lastCompletedAt?: Date; lastError?: string },
  origin: "PIPELINE" | "ADMIN" | "USER_REQUEST",
  status: RecordStatus, mergedIntoId?: ObjectId,
  createdAt, updatedAt }
```

Indexes: `{slug:1}` unique · `{brandId:1, normalizedName:1}` · `{categoryId:1, status:1}` · `{searchText:"text"}` (or Atlas Search) · `{"specs.key":1, "specs.valueNumber":1}` · `{status:1, "refresh.state":1}`

Notes:

- `refresh.lockedUntil` is a lease. When 100 users research the same new product, claim it with one atomic `findOneAndUpdate({_id, $or:[{"refresh.lockedUntil":{$lt:now}}, {"refresh.lockedUntil":{$exists:false}}]}, …)`. Only the winner enqueues ingestion; everyone else subscribes to the result.
- **Delta-only refresh (constant vs. volatile data):** Before queuing ingestion, check freshness windows (config defaults: `6h` for volatile prices/availability/shipping, `7d` for reviews, `30d` for canonical specs/identity). Fresh stages are marked `SKIPPED` (reused from DB) so only stale volatile data is re-scraped/re-extracted.
- `releasedAtPrecision` exists because many sources only give a month or a year.

### 4.5 `productVariant`

```ts
{ _id, productId,
  variantKey: string,                  // canonical, sorted: "color=black|storage=512gb"; "default" when no options
  label: string,                       // "Black / 512 GB"
  options: { key: string; value: string; displayValue: string }[],
  isDefault: boolean, isBundle: boolean, bundleNote?: string,
  specOverrides: ResolvedSpec[],       // DERIVED: only specs that differ from the product's
  images: Image[],
  status: RecordStatus, mergedIntoId?: ObjectId,
  createdAt, updatedAt }
```

Indexes: `{productId:1, variantKey:1}` unique · `{productId:1, status:1}`

The normalizer must canonicalize option values first (`512GB`, `512 GB`, `0.5TB` → `512gb`), otherwise you get duplicate variants.

### 4.6 `productIdentifier`

Separate collection so uniqueness is enforced by an index, not by application code.

```ts
{ _id, type: IdentifierType,
  value: string,                       // normalized: GTIN zero-padded to 14 digits; others uppercase, trimmed, no spaces
  scopeKey: string,                    // "GLOBAL" | "BRAND:<brandId>" | "SOURCE:<sourceId>"
  productId, variantId?: ObjectId,
  originalFormat?: "UPC" | "EAN" | "GTIN" | "ASIN",
  sourceId?: ObjectId, evidenceId?: ObjectId, createdAt }
```

Indexes: `{type:1, value:1, scopeKey:1}` unique · `{productId:1}` · `{variantId:1}`

On duplicate-key error (code 11000), do not throw. The same GTIN on two variants happens in real catalogs. Set the listing to `NEEDS_REVIEW` with the conflict in `match.reasons`.

### 4.7 `source`

One row per data source adapter.

```ts
{ _id, key: string,                    // "daraz-bd", "rtings", "reddit"
  name, type: SourceType, domain, baseUrl,
  countries: string[],                 // empty = global
  ingestion: IngestionMethod, adapterKey: string, capabilities: SourceCapability[],
  trust: Partial<Record<EvidenceSubject, number>>,     // 0..1 per claim type (PRD §3.8: reliability depends on claim type)
  policy: { respectsRobotsTxt: boolean; rateLimitPerMinute: number; termsUrl?: string;
            storeFullText: boolean; maxExcerptChars: number; imageRights: ImageRights },
  affiliate: { enabled: boolean; programId?: string; linkTemplate?: string; disclosureText?: string },
  health: { consecutiveFailures: number; lastSuccessAt?: Date; lastFailureAt?: Date; lastError?: string },
  status: SourceStatus, createdAt, updatedAt }
```

Indexes: `{key:1}` unique · `{type:1, status:1}` · `{countries:1}`

`policy.storeFullText = false` means the pipeline keeps only `excerpt` (≤ `maxExcerptChars`) and extracted signals. Set this per source from its terms. Move `status` to `DEGRADED` automatically when `consecutiveFailures` crosses a threshold, and back to `ACTIVE` on success.

### 4.8 `seller`

```ts
{ _id, name, normalizedName, slug, type: SellerType,
  sourceId: ObjectId,                  // where they sell (own site = that retailer's source)
  externalId?: string,                 // seller id on a marketplace
  domain?: string, url?: string, countries: string[],
  authorizedForBrandIds: ObjectId[],
  trust: { rating?: number; ratingCount?: number; isPlatformVerified?: boolean; observedAt?: Date },
  status: RecordStatus, mergedIntoId?: ObjectId, createdAt, updatedAt }
```

Indexes: `{sourceId:1, externalId:1}` unique, partial `{externalId:{$exists:true}}` · `{slug:1}` unique · `{normalizedName:1}` · `{domain:1}` · `{authorizedForBrandIds:1}`

### 4.9 `listing`

One seller's offer for one variant on one source. Holds the current snapshot. History lives in `priceObservation`.

```ts
{ _id,
  listingKey: string,                  // `${sourceId}|${sellerId}|${externalId ?? canonicalUrl}`
  sourceId, sellerId,
  externalId?: string, url: string, canonicalUrl: string,   // canonicalUrl = tracking params stripped
  outboundUrl?: string, isAffiliate: boolean,                 // outboundUrl = affiliate-converted URL when source.affiliate.enabled = true
  title: string, rawAttributes?: Record<string, string>,    // size-capped, raw extracted key/values
  productId?: ObjectId, variantId?: ObjectId,               // null while UNMATCHED
  match: { result: MatchResult; state: MatchState; method: MatchMethod; confidence: number /*0..1*/;
           reasons: string[]; candidateVariantIds?: ObjectId[]; decidedBy?: "SYSTEM" | string; decidedAt?: Date },
  condition: Condition, country: string, currency: string,
  current: { priceMinor?: Minor; listPriceMinor?: Minor; shippingMinor?: Minor; estimatedTotalMinor?: Minor;
             taxIncluded?: boolean; availability: Availability; lastChangedAt: Date; capturedAtKnown?: boolean },
  warranty?: { provider: WarrantyProvider; months?: number; notes?: string },
  returnPolicy?: { returnable?: boolean; windowDays?: number; notes?: string },
  flags: { code: ListingFlag; severity: FlagSeverity; detail?: string; detectedAt: Date; evidenceId?: ObjectId }[],
  status: ListingStatus,
  firstSeenAt, lastCheckedAt, lastSeenAt: Date,             // checked = we looked, seen = it existed with data
  nextCheckAt: Date, failCount: number,
  createdAt, updatedAt }
```

Indexes:

- `{listingKey:1}` unique
- `{variantId:1, country:1, status:1, "current.priceMinor":1}` (where-to-buy, lowest price)
- `{productId:1, country:1, condition:1, status:1, "current.priceMinor":1}` (used/refurbished/open-box alternatives by price)
- `{productId:1, country:1, status:1}`
- `{status:1, nextCheckAt:1}` (scheduler)
- `{"match.state":1, updatedAt:-1}` partial `{"match.state":"NEEDS_REVIEW"}` (editor review queue)
- `{sellerId:1}` · `{canonicalUrl:1}`

Rules:

- `listPriceMinor` is the struck-through price. Keep it: it exposes fake discounts.
- `estimatedTotalMinor` = price + shipping only when shipping is known; otherwise absent.
- Only `ACTIVE` listings with `availability` in `IN_STOCK` or `LOW_STOCK` feed price statistics.
- Flags are warning signals, never fraud labels. No flag name accuses a seller.
- One worker per listing at a time (queue job keyed by `listingId`), so `current` doesn't race.
- Every user-clickable product/seller link routes through `GET /v1/out/:listingId`, which converts `canonicalUrl` via `source.affiliate.linkTemplate` when `source.affiliate.enabled` is true (or uses `outboundUrl` if pre-computed), falling back to `canonicalUrl` when disabled.
- `OPEN_BOX`, `REFURBISHED`, and `USED` listings are excluded from `NEW` price statistics and surfaced as Condition Alternatives with savings computed against the `NEW` `variantPriceSummary.lowestMinor`.

### 4.10 `priceObservation` (standard collection on Atlas Free M0; optional time-series on dedicated)

```js
// Configured as a standard collection for 100% compatibility with MongoDB Atlas Free (M0):
db.createCollection("priceObservation")
db.priceObservation.createIndex(
  { observedAt: 1 },
  { expireAfterSeconds: 31536000 }
) // 12-month TTL
db.priceObservation.createIndex({ listingId: 1, observedAt: -1 })
```

```ts
{ _id: ObjectId,
  listingId: ObjectId,
  observedAt: Date,
  priceMinor?: Minor, listPriceMinor?: Minor, shippingMinor?: Minor,
  availability: Availability, taxIncluded?: boolean, currency: string,
  isOutlier: boolean, outlierReason?: string, runId?: ObjectId }
```

Rules:

- **Write only on change** (price, list price, shipping or availability). `listing.lastCheckedAt` proves freshness, so no heartbeat rows. The rollup carries the last known value forward while the listing was `ACTIVE`.
- `meta` holds only `listingId` on purpose. If a listing is re-matched to a different variant, nothing in this collection is wrong; you rebuild `priceDaily` for the affected variants.
- Outliers are stored with `isOutlier = true` and excluded from every statistic.
- **Parse-anomaly & outlier detection (config-driven defaults, evaluated against `listing.current.priceMinor` or `variantPriceSummary` median when available):**
  - `PRICE_PARSE_ANOMALY`: `priceMinor <= 0`, `< 20%` of baseline (e.g. `৳6,490` read as `6.49`), or `> 500%` of baseline. Stored with `isOutlier = true`, flagged on `listing`, and `listing.current.priceMinor` is **not** updated. **2-check confirmation:** if the next check observes the same price (within `±2%`), accept it as real, update `listing.current`, write a normal `priceObservation`, and clear the flag; if price returns to normal, clear the flag.
  - `UNUSUALLY_LOW_PRICE`: passes parse sanity (`>= 20%` of baseline) but `< 65%` of `d90.medianMinor` (or active `NEW` offer median when `offerCount >= 3`). Updates `listing.current` and adds a `WARNING` flag (not marked `isOutlier`, so real flash sales still appear with a caution signal).
  - `UNUSUALLY_HIGH_PRICE`: `> 150%` of `d90.medianMinor` (or active `NEW` offer median when `offerCount >= 3`).
- If you can't use time-series collections, use a normal collection with the same fields and the same index.

### 4.11 `priceDaily` (derived)

```ts
{ _id, variantId, country, currency, condition: Condition,
  date: Date,                          // UTC midnight; convert to the user's timezone at display time
  minPriceMinor: Minor, maxPriceMinor: Minor, medianPriceMinor: Minor, avgPriceMinor: Minor,
  minTotalMinor?: Minor,
  offerCount: number, inStockOfferCount: number,
  lowestListingId: ObjectId, lowestSellerId: ObjectId,
  observationCount: number, computedAt: Date }
```

Indexes: `{variantId:1, country:1, currency:1, condition:1, date:1}` unique

### 4.12 `variantPriceSummary` (derived)

One read for the product page's price block and "price status".

```ts
{ _id, variantId, productId, country, currency, condition: Condition,
  currentLowest?: { priceMinor: Minor; totalMinor?: Minor; listingId: ObjectId; sellerId: ObjectId; observedAt: Date },
  offerCount: number, inStockOfferCount: number,
  allTime: { lowestMinor?: Minor; lowestAt?: Date; highestMinor?: Minor; highestAt?: Date },
  windows: { d30?: Win; d90?: Win; d365?: Win },       // Win = { minMinor, maxMinor, avgMinor, medianMinor, daysWithData }
  changePct: { d7?: number; d30?: number; d90?: number },   // absent when there isn't enough data
  status: PriceStatus, historyDays: number,
  firstObservedAt?: Date, lastObservedAt?: Date, computedAt: Date }
```

Indexes: `{variantId:1, country:1, currency:1, condition:1}` unique · `{productId:1, country:1}`

`status` is `INSUFFICIENT_DATA` until there are enough days of history and offers (`historyDays >= 14` and `offerCount >= 2` in config). Never show "good deal" on thin data. Each `changePct.d7` / `d30` / `d90` field is omitted (`undefined`) unless recorded daily series spans at least that full lookback window (`earliest.date <= cutoff(days)`). When all active matched offers go out of stock (`eligible.length === 0`), recompute clears `currentLowest` (`$unset`) and resets `offerCount: 0` / `inStockOfferCount: 0`.

Recommended `PriceStatus` classification (evaluated once gated, using `d90` or falling back to `d30` if `d90.daysWithData < 14`):

- `AT_HISTORICAL_LOW`: `currentLowest.priceMinor <= allTime.lowestMinor` (or within `<= 1%` above `allTime.lowestMinor`).
- `NEAR_LOW`: `currentLowest.priceMinor <= win.minMinor * 1.05` or `< win.medianMinor * 0.90`.
- `TYPICAL`: `win.medianMinor * 0.90 <= currentLowest.priceMinor <= win.medianMinor * 1.10`.
- `ABOVE_TYPICAL`: `currentLowest.priceMinor > win.medianMinor * 1.10`.

### 4.13 `evidence`

Every significant claim points here. Specs, warranty, lifecycle dates, features, identity decisions.

```ts
{ _id,
  subject: EvidenceSubject, subjectKey?: string,       // spec key, theme key, "manufacturer_warranty"…
  productId?, variantId?, sellerId?, listingId?: ObjectId,
  sourceId: ObjectId, sourceType: SourceType,          // sourceType denormalized
  url: string, title?: string,
  claimKind: ClaimKind,
  claim: string,                                       // short extraction in our words, ≤ 500 chars
  value?: { type: SpecValueType; number?: number; text?: string; bool?: boolean; min?: number; max?: number;
            unit?: string;                             // as the source wrote it
            rawText: string;                           // original string, e.g. "30 hrs (NC on)"
            normalizedNumber?: number; normalizedUnit?: string },
  context?: string,                                    // test conditions: "ANC on, 50% volume"
  confidence: number,                                  // 0..1
  status: EvidenceStatus, supersededById?: ObjectId,
  observedAt: Date,
  snapshot?: { storageKey?: string; contentHash: string; fetchedAt: Date },   // raw page lives in object storage
  extractedBy: ExtractionMethod, modelInfo?: ModelInfo,
  dedupeKey: string,                                   // SHA-256 hash of (sourceId|url|subject|subjectKey|productId|variantId|value-or-claim)
  createdAt, updatedAt }
```

Indexes: `{dedupeKey:1}` unique · `{productId:1, subject:1, subjectKey:1, status:1}` · `{variantId:1, subject:1, subjectKey:1}` · `{listingId:1}` · `{sourceId:1, observedAt:-1}`

Rules:

- Re-seeing an unchanged `ACTIVE` claim updates `observedAt`; it does not insert (that's what `dedupeKey` is for). A changed value inserts a new `ACTIVE` row and marks prior `ACTIVE` rows from the same `(sourceId, subject, subjectKey, productId, variantId, sellerId, listingId)` tuple as `SUPERSEDED` (if a previously `SUPERSEDED` value recurs, it reactivates cleanly while `RETRACTED` rows stay retracted).
- `claimKind` is how the UI separates facts, source claims, measurements, opinions and AI output (PRD §3.8).
- **Spec resolution** rule (writes `product.specs`): independent sources agree, or manufacturer and measurement agree → `VERIFIED`; one source → `SINGLE_SOURCE`; sources disagree → `CONFLICTING` with both `claimed` and `measured` kept; only weak or AI-derived evidence → `UNVERIFIED`. If nothing exists the spec is simply absent, and the UI shows "Information not verified".

### 4.14 `review`

Customer and professional reviews.

```ts
{ _id, kind: ReviewKind, productId, variantId?: ObjectId,
  sourceId, externalId?: string, url?: string,
  ratingValue?: number, ratingMax?: number, rating5?: number,   // rating5 = normalized to 0..5
  title?: string,
  text?: string,                       // only if source.policy.storeFullText
  excerpt?: string,                    // otherwise ≤ source.policy.maxExcerptChars
  language?: string, country?: string,
  reviewedAt?: Date,
  verifiedPurchase?: boolean | null,   // null = source doesn't say
  helpfulCount?: number,
  editorial?: { verdict?: string; score?: number; scoreMax?: number; pros: string[]; cons: string[];
                measurements: { key: string; value: number; unit?: string; specKey?: string; evidenceId?: ObjectId }[] },
  analysis?: { sentiment: Sentiment; mentions: ThemeMention[]; modelInfo: ModelInfo; analyzedAt: Date; version: number },
  contentHash: string,                 // hash(sourceId + normalized text) for dedup
  status: ContentStatus, collectedAt: Date, createdAt, updatedAt }

type ThemeMention = { themeId: ObjectId; themeKey: string; polarity: Sentiment; snippet?: string /*≤200 chars*/; confidence: number };
```

Indexes: `{sourceId:1, externalId:1}` unique, partial `{externalId:{$exists:true}}` · `{productId:1, contentHash:1}` unique · `{productId:1, kind:1, status:1, reviewedAt:-1}` · `{variantId:1}` · `{"analysis.mentions.themeId":1, productId:1}`

Notes:

- `text` is kept `null` on the free tier; store `excerpt` only (≤ 500 chars) to respect space and copyright.
- No reviewer names or profile ids are stored. You don't need them and they're personal data.
- `editorial.verdict` is your paraphrase, not the reviewer's text. Professional reviews are for analysis and linking out, not republishing.
- Bump `analysis.version` when the prompt or model changes so you can re-run only stale analyses.

### 4.15 `reviewTheme`

```ts
{ _id, key, label, description?, categoryIds: ObjectId[],   // empty = global
  status: RecordStatus,                                      // AI-proposed themes start as DRAFT until an editor approves
  createdAt, updatedAt }
```

Indexes: `{key:1}` unique · `{categoryIds:1}`

### 4.16 `communityPost` (Phase 2)

```ts
{ _id, sourceId, externalId: string, type: CommunityPostType, parentExternalId?: string,
  communityName: string,               // subreddit or forum section
  url: string, title?: string, text?: string, excerpt?: string,
  postedAt: Date, score?: number, replyCount?: number, language?: string,
  productLinks: { productId: ObjectId; variantId?: ObjectId; confidence: number; method: MatchMethod }[],  // max 10
  analysis?: { sentiment: Sentiment; mentions: ThemeMention[]; modelInfo: ModelInfo; analyzedAt: Date; version: number },
  contentHash: string, status: ContentStatus, collectedAt: Date, createdAt, updatedAt }
```

Indexes: `{sourceId:1, externalId:1}` unique · `{"productLinks.productId":1, postedAt:-1}` · `{"analysis.mentions.themeId":1}`

When the source reports a post deleted: set `REMOVED_AT_SOURCE` and null out `text` and `excerpt`.

### 4.17 `issueCluster` (Phase 2, derived)

Recurring complaints, with the counts needed to avoid overclaiming (PRD §3.5).

```ts
{ _id, productId, variantIds: ObjectId[],                  // empty = all variants
  themeId, clusterKey: string,                              // stable slug: "hinge-cracking"
  title: string, summary: string,                           // ≤ 400 chars, our words
  severity?: IssueSeverity,
  counts: { customerReviews: number; professionalReviews: number; communityPosts: number },
  analyzed: { customerReviews: number; communityPosts: number },   // denominators
  prevalence: number,                                       // customer mentions / customer reviews analyzed
  confidence: ConfidenceLevel,
  representative: { type: IssueRefType; refId: ObjectId; snippet: string; sourceId: ObjectId }[],  // max 5
  firstSeenAt, lastSeenAt: Date,
  status: IssueStatus, computedAt: Date }
```

Indexes: `{productId:1, clusterKey:1}` unique · `{productId:1, status:1, prevalence:-1}`

Below your configured minimum (suggest 5 mentions and 2% prevalence) the cluster stays `confidence: LOW`, and the UI says "isolated reports", not "common issue".

### 4.18 `productInsight` (derived, one per product)

```ts
{ _id, productId,                                          // unique
  rating: { customer?: { average: number; count: number; distribution: { "1": number; "2": number; "3": number; "4": number; "5": number } };
            professional?: { average: number; count: number };
            sourceReported: { sourceId: ObjectId; average: number; ratingMax: number; count: number; observedAt: Date }[] },
  themeStats: { themeId: ObjectId; themeKey: string; channel: InsightChannel;
                positive: number; negative: number; mixed: number; neutral: number }[],
  summary?: { headline: string;
              pros: { text: string; evidenceIds: ObjectId[] }[];
              concerns: { text: string; evidenceIds: ObjectId[] }[];
              generatedAt: Date; modelInfo: ModelInfo; inputsHash: string },
  analyzedCounts: { customerReviews: number; professionalReviews: number; communityPosts: number },
  computedAt: Date }
```

Indexes: `{productId:1}` unique

`sourceReported` exists because many sites only publish an aggregate ("4.6 from 2,843 ratings") and not the individual reviews. Regenerate `summary` only when `inputsHash` changes.

### 4.19 `productRelationship`

```ts
{ _id, fromProductId, toProductId, type: RelationType, origin: RelationOrigin,
  score?: number,                                          // similarity 0..1
  pricePosition?: PricePosition, priceDeltaPct?: number,   // ALTERNATIVE only; refreshed by job
  priceComparedAt?: Date, priceCountry?: string,
  explanation?: { similarities: string[]; differences: { specKey?: string; text: string }[]; tradeoffs: string[];
                  evidenceIds: ObjectId[]; generatedAt: Date; modelInfo: ModelInfo },
  status: RelationStatus, createdAt, updatedAt }
```

Indexes: `{fromProductId:1, toProductId:1, type:1}` unique · `{fromProductId:1, type:1, status:1, score:-1}` · `{toProductId:1, type:1}`

Rules:

- `SUCCESSOR` is stored once (`from` = older, `to` = newer). Read it backwards for predecessor.
- `ALTERNATIVE` is directional and stored in both directions as separate rows, because "cheaper than" is not symmetric.
- `from ≠ to`. Check for cycles in `SUCCESSOR` chains in code before insert.
- `explanation` is generic. Explanations tied to a user's requirements live in `researchReport`.

### 4.20 `warrantyTerm` (Phase 2)

```ts
{ _id, productId, variantId?: ObjectId, provider: WarrantyProvider, country: string,
  durationMonths?: number, coverage?: string, returnWindowDays?: number,
  repairInfoUrl?: string, termsUrl?: string, evidenceId: ObjectId,
  status: RecordStatus, createdAt, updatedAt }
```

Indexes: `{productId:1, variantId:1, provider:1, country:1}` unique · `{productId:1, country:1}`

`OFFICIAL_DISTRIBUTOR` matters in markets like Bangladesh, where local-distributor warranty and global manufacturer warranty can differ for the same product. Seller-specific warranty stays on `listing.warranty`.

### 4.21 `ownershipCostItem` (Phase 2)

```ts
{ _id, productId, variantId?: ObjectId, country: string, currency: string,
  kind: CostKind, name: string, amountMinor: Minor, recurrence: CostRecurrence,
  perUnit?: { unitLabel: string; yield?: number },         // e.g. "cartridge", yield 1500 pages
  lifetimeMonths?: number, isRequired: boolean,
  evidenceId?: ObjectId, observedAt: Date, isActive: boolean, createdAt, updatedAt }
```

Indexes: `{productId:1, country:1, isActive:1}`

Totals are never stored. Compute purchase + items over a horizon the user chooses at read time. Return "cannot compute" if a required item is missing.

### 4.22 `embedding`

```ts
{ _id, ownerType: EmbeddingOwnerType, ownerId: ObjectId, model: string, dimensions: number,
  textHash: string, vector: number[], createdAt }
```

Indexes: `{ownerType:1, ownerId:1, model:1}` unique · vector search index on `vector` (Atlas Vector Search)

Re-embed only when `textHash` changes. Changing the embedding model means new rows alongside old ones, then a cleanup pass.

### 4.23 `userPreference` (Phase 2)

```ts
{ _id, userId: string,                                     // unique
  country?: string, currency?: string, locale?: string,
  budgetSensitivity?: ImportanceLevel, longevityPreference?: ImportanceLevel,
  repairabilityImportance?: ImportanceLevel, warrantyImportance?: ImportanceLevel,
  localSellerPreference?: ImportanceLevel, premiumPreference?: PremiumPreference,
  preferredBrandIds: ObjectId[], avoidedBrandIds: ObjectId[],      // max 50 each
  notifications: { email: boolean; webPush: boolean; inApp: boolean },
  createdAt, updatedAt }
```

Indexes: `{userId:1}` unique

Unset means "no preference". Don't fill defaults, or the personalization will claim things the user never said.

> **Phase 2 enforcement:** `notifications.webPush` must be validated as `false` on write by `StandardSchemaValidationPipe` in Phase 2 — the `WEB_PUSH` channel and `pushSubscription` collection do not exist yet (Phase 3). Never silently ignore a `webPush: true` write; reject it with a `422`.

### 4.24 `savedProduct` (Phase 2)

```ts
{ _id, userId: string, productId, variantId: ObjectId, country: string,
  preferredSellerIds: ObjectId[], notes?: string /*≤2000*/, tags: string[],
  tracking: { enabled: boolean; enabledAt?: Date },
  createdAt, updatedAt }
```

Indexes: `{userId:1, variantId:1, country:1}` unique · `{userId:1, createdAt:-1}` · `{variantId:1, country:1, "tracking.enabled":1}` (the scheduler uses this to decide which listings to check more often)

### 4.25 `priceAlert` (Phase 2)

```ts
{ _id, userId: string, productId, variantId: ObjectId, country: string, currency: string,
  type: AlertType, basis: PriceBasis,
  targetPriceMinor?: Minor, percentDrop?: number, baselinePriceMinor?: Minor,   // baseline fixed when the alert is created
  sellerIds: ObjectId[],                                   // empty = any seller
  conditions: Condition[],                                 // default ["NEW"]
  mode: AlertMode, cooldownHours: number,
  channels: NotificationChannel[],
  ruleKey: string,                                         // type|basis|target|percent|sorted sellers|sorted conditions
  status: AlertStatus, statusReason?: AlertStatusReason,
  lastEvaluatedAt?: Date, lastTriggeredAt?: Date, lastTriggeredPriceMinor?: Minor, triggerCount: number,
  expiresAt?: Date, createdAt, updatedAt }
```

Indexes: `{variantId:1, country:1, status:1}` (evaluate on price change) · `{userId:1, status:1, createdAt:-1}` · `{userId:1, variantId:1, country:1, ruleKey:1}` unique, partial `{status:"ACTIVE"}` · `{expiresAt:1}` partial `{status:"ACTIVE"}`

Rules:

- Evaluation is event-driven: a listing price change looks up active alerts by `{variantId, country}`. No full scan.
- **Preference enforcement:** Dispatching notifications must intersect `priceAlert.channels` with `userPreference.notifications` (`email`, `webPush`, `inApp`). Channels disabled in `userPreference.notifications` are `SKIPPED` (not sent).
- `WEB_PUSH` is deferred to Phase 3 (requires a `pushSubscription` collection + VAPID keys; schema: `{ _id, userId: string, endpoint: string, keys: { p256dh: string; auth: string }, createdAt }`). Phase 2 supports `EMAIL` and `IN_APP` only.
- `TARGET_PRICE` compares against `basis` (`ITEM_PRICE` or `ESTIMATED_TOTAL`). If `ESTIMATED_TOTAL` is chosen but a listing has no shipping data, skip that listing (UI warns when selected sellers lack `shippingMinor`).
- `PERCENT_DROP` locks `baselinePriceMinor` from `variantPriceSummary.currentLowest` at creation time; reject creation (`400`) if no active `currentLowest` (or explicit baseline) exists.
- `ONCE` → `TRIGGERED` after firing. `REPEATING` obeys `cooldownHours` and only re-fires when the price falls below `lastTriggeredPriceMinor`.
- Per-user caps are in config (suggest 50 active alerts, 200 saved products).

### 4.26 `notification` (Phase 2)

```ts
{ _id, userId: string, type: NotificationType, channel: NotificationChannel,   // one row per channel
  dedupeKey: string,                                       // `${alertId}|${listingId}|${priceMinor}|${channel}`
  title: string, body: string,
  data: { alertId?: ObjectId; productId?: ObjectId; variantId?: ObjectId; listingId?: ObjectId; sellerId?: ObjectId;
          priceMinor?: Minor; currency?: string; researchSessionId?: ObjectId },
  delivery: { status: DeliveryStatus; attempts: number; lastAttemptAt?: Date; sentAt?: Date; error?: string; providerMessageId?: string },
  readAt?: Date, createdAt, expiresAt: Date }
```

Indexes: `{dedupeKey:1}` unique · `{userId:1, readAt:1, createdAt:-1}` · `{"delivery.status":1, createdAt:1}` partial `{"delivery.status":"PENDING"}` · `{expiresAt:1}` TTL (`expireAfterSeconds: 0`, set `expiresAt` to createdAt + 90 days)

Don't copy the user's email here. Read it from Better Auth at send time. Stop sending and set `DELIVERY_FAILING` on the alert after repeated bounces.

### 4.27 `researchSession`

```ts
{ _id, userId: string,                                     // anonymous users included
  mode: ResearchMode, inputType: QueryInputType, rawInput: string,   // ≤ 2000 chars
  isShared: boolean,                                         // false by default; user opts in to share
  shareToken?: string,                                       // URL-safe random token; unique index; only set when isShared = true
  intent: {
    categoryId?: ObjectId, categoryText?: string, brandIds: ObjectId[], brandNames: string[], productIds: ObjectId[], productNames: string[], variantIds: ObjectId[],
    budget?: { minMinor?: Minor; maxMinor?: Minor; currency: string },
    country: string, usage: string[],
    requirements: { key: string; label: string; type: RequirementType; value?: string | number | boolean; unit?: string }[],
    priorities: { attribute: string; level: ImportanceLevel }[],
    parsedBy: ModelInfo, parseConfidence: number },
  preferencesSnapshot?: Partial<UserPreferenceFields>,     // frozen so old reports stay explainable
  idempotencyKey?: string,                                 // 24h replay dedup key (unique per userId)
  quotaCharges: Date[],                                    // timestamps charged against AI research quota
  status: ResearchStatus,
  clarifications?: { key: string; question: string; options: string[]; answer?: string }[],
  stages: { key: ResearchStage; status: StageStatus; startedAt?: Date; finishedAt?: Date;
            counts?: Record<string, number>; error?: { code: IngestionErrorCode; message: string } }[],
  productIds: ObjectId[],                                  // products actually researched, max 20
  feedback?: { productId: ObjectId; action: FeedbackAction; createdAt: Date }[],
  reportId?: ObjectId,
  failure?: { code: string; message: string },
  startedAt?: Date, completedAt?: Date, createdAt, updatedAt }
```

Indexes: `{userId:1, createdAt:-1}` · `{userId:1, quotaCharges:1}` · `{userId:1, idempotencyKey:1}` (unique, partial `{idempotencyKey:{$exists:true}}`) · `{status:1, updatedAt:1}` (partial `{status:'RUNNING'}` reaper) · `{productIds:1}` · `{shareToken:1}` (unique, partial `{shareToken:{$exists:true}}`)

`stages` drives the progress UI from PRD §3.4. A reaper marks sessions `FAILED` when `RUNNING` and `updatedAt` is older than your timeout.

- **Clarification rule:** `NEEDS_CLARIFICATION` is used only for ambiguous `NATURAL_LANGUAGE` queries (max 1 turn, 1–3 skippable questions; never for `PRODUCT_NAME`, `MODEL_NUMBER`, or `URL`) and does not consume research quota until queued.
- **Cross-user reuse:** Reuse verified `product` / `evidence` / `variantPriceSummary` records across users within freshness windows; reuse a full `researchReport` only when `(productId/variantId, country, mode)` matches exactly and no custom requirements differ (otherwise run `BUILD_REPORT` cheaply on top of cached DB evidence).

### 4.28 `researchMessage`

```ts
{ _id, sessionId, userId: string, role: MessageRole, content: string,   // ≤ 4000 chars
  evidenceIds: ObjectId[],                                              // max 20, assistant messages only
  modelInfo?: ModelInfo, createdAt }
```

Indexes: `{sessionId:1, createdAt:1}` · `{userId:1}`

### 4.29 `researchReport`

```ts
{ _id, sessionId, userId: string,                                       // sessionId unique
  schemaVersion: number,                                                  // v2 = blocks[] only (no legacy sections[])
  verdict?: ReportVerdict,
  blocks: ReportBlock[],                                                  // v2 canonical typed response blocks (IDs only for sources/listings; hydrated at read time)
  notices: { code: NoticeCode; message?: string }[],                      // pipeline-time deterministic warnings (STALE_DATA derived at read time)
  fit: { productId: ObjectId; variantId: ObjectId; rank: number;
         passed:   { label: string; evidenceIds: ObjectId[] }[],       // "✓ within budget"
         tradeoffs:{ label: string; evidenceIds: ObjectId[] }[] }[],   // "✗ heavier than B"
  priceSnapshot: { variantId: ObjectId; listingId: ObjectId; sellerId: ObjectId; priceMinor: Minor; currency: string; observedAt: Date }[],
  dataSnapshotAt: Date, staleAfter: Date,
  modelInfo: ModelInfo, createdAt, updatedAt }
```

Indexes: `{sessionId:1}` unique · `{userId:1, createdAt:-1}`

Hallucination guard (PRD §4), enforced at write time:

- Any claim without `evidenceIds` is saved as `support: UNVERIFIED` and renders as "Information not verified".
- Prices, specs, review counts and warranty terms in the report must come from structured data or `priceSnapshot`, not from the model's prose.
- `SOURCES` is built at read time from the evidence referenced in claims; it isn't stored.
- Past `staleAfter` the UI warns and offers a refresh.
- **`schemaVersion` handling:** When `schemaVersion` on a stored report does not match the current application version, the UI must show a stale banner ("This report was generated with an older format") and offer a regenerate action. The application does not read or render older block formats; it never migrates stored reports in place.

### 4.30 `ingestionRun`

```ts
{ _id, sourceId, kind: RunKind, trigger: RunTrigger,
  target: { productId?: ObjectId; listingId?: ObjectId; query?: string },
  status: RunStatus,
  counts: { fetched: number; parsed: number; created: number; updated: number; unchanged: number; rejected: number; failed: number },
  errors: { code: IngestionErrorCode; message: string; url?: string }[],   // max 20
  durationMs?: number, startedAt?: Date, finishedAt?: Date, createdAt, expiresAt: Date }
```

Indexes: `{sourceId:1, createdAt:-1}` · `{status:1, createdAt:-1}` · `{expiresAt:1}` TTL (createdAt + 30 days)

Covers PRD §3.8 (source, parser and AI failures, stale data). Job queue state lives in the `job` collection (§4.32). This is the durable audit trail.

### 4.31 `adminAuditLog`

```ts
{ _id, actorUserId: string, action: AdminAction, targetType: AuditTargetType, targetId: string,
  summary: string, before?: object, after?: object, ip?: string, createdAt }
```

Indexes: `{targetType:1, targetId:1, createdAt:-1}` · `{actorUserId:1, createdAt:-1}`

Write it for every catalog merge, manual rematch, evidence retraction and source change. Better Auth does not log admin actions, so write `USER_BAN`, `USER_UNBAN` and `USER_ROLE_CHANGE` from your own admin endpoints.

### 4.32 `job`

Replaces BullMQ/Redis for zero-cost background execution via Mongo leases.

```ts
{ _id, type: JobType, payload: object, status: JobStatus,
  isLive: boolean,                       // true when status in [QUEUED, RUNNING]
  runAt: Date, attempts: number, maxAttempts: number,
  lockedBy?: string, lockedUntil?: Date,
  dedupeKey?: string, lastError?: string,
  createdAt, updatedAt, expiresAt: Date }
```

Indexes: `{status:1, runAt:1}` · `{dedupeKey:1}` unique, partial `{isLive: true}` · `{status:1, lockedUntil:1}` partial `{status: "RUNNING"}` · `{expiresAt:1}` TTL (30 days).

Claim atomically with `findOneAndUpdate({status:"QUEUED", runAt:{$lte:now}}, {$set:{status:"RUNNING", lockedBy, lockedUntil: now+leaseMs}, $inc:{attempts:1}}, {sort:{runAt:1}})`. Backoff: `runAt = now + 2^attempts × 30s`; after `maxAttempts`, mark `DEAD`.

---

## 5. Edge cases and how the design handles them

| Case                                                               | Handling                                                                                                                                                                                                                   |
| ------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Same GTIN on two variants                                          | Unique-index violation is caught; listing goes to `NEEDS_REVIEW` with reasons.                                                                                                                                             |
| Listing title says "XM5", GTIN says XM4                            | `match.state = NEEDS_REVIEW`, flag `SPEC_MISMATCH`. Never auto-accepted below the confidence threshold.                                                                                                                    |
| Refurbished / used / open-box listing                              | `condition` set and flag `USED_OR_REFURBISHED`. Excluded from the headline price (summaries are keyed by `condition`, default `NEW`).                                                                                      |
| Gray-market / wrong-region unit                                    | Flag `REGION_MISMATCH`; `warranty.provider` shows who actually backs it.                                                                                                                                                   |
| Bundle listing (headphones + case + gift)                          | `match.result = BUNDLE`; matched to a bundle variant (`isBundle`) or left unmatched. Not mixed into the base variant's price.                                                                                              |
| Accessory / spare part listing (earpads, case, cable, charger)     | Rejected during entity matching (`ACCESSORY_OR_PART`) so it never matches the main hardware product's `listing` or corrupts `variantPriceSummary`.                                                                         |
| Region / variant spec bleed (e.g. US Snapdragon vs. BD Exynos)     | Scope variant- and region-sensitive `evidence` & `review` records to `variantId` / `country`; label cross-variant or cross-region measurements explicitly in reports.                                                      |
| Superseded / removed evidence & discontinued product               | Exclude `SUPERSEDED` / `REMOVED_AT_SOURCE` evidence from synthesis; surface `lifecycle.isDiscontinued` + `SUCCESSOR` prominently so `BUY_NOW` is never shown without warning.                                              |
| Variant not yet known                                              | Listing stays `UNMATCHED` with `candidateVariantIds`; an editor or a later run creates the variant.                                                                                                                        |
| Duplicate products found later                                     | Merge: `status = MERGED`, `mergedIntoId`, identifiers and listings repointed, audit row written. Saved items and alerts resolve via redirect; alerts on a merged variant get `DISABLED / VARIANT_MERGED` or are repointed. |
| Product with no options                                            | One default variant (`variantKey = "default"`).                                                                                                                                                                            |
| Price parsed wrong (e.g. ৳6,490 read as 6.49)                      | `PRICE_PARSE_ANOMALY` (`<= 0`, `< 20%`, or `> 500%` of baseline): `isOutlier = true`, excluded from stats, `listing.current` not updated. Confirmed or cleared on the next check (2-check rule).                           |
| Real flash sale vs. unusually low price                            | `20%–65%` of median updates `listing.current` and `priceObservation` (not `isOutlier`) and adds `UNUSUALLY_LOW_PRICE` (`WARNING`) so genuine sales show with a caution signal.                                             |
| Out-of-stock price                                                 | Stored, but not counted in price statistics or alerts.                                                                                                                                                                     |
| Shipping unknown                                                   | `estimatedTotalMinor` absent. Alerts on `ESTIMATED_TOTAL` skip the listing.                                                                                                                                                |
| Fake discount (`listPriceMinor` inflated)                          | Kept so the UI can show the actual price history next to the claimed discount.                                                                                                                                             |
| Checkout-only coupons / bank / promo-code discounts                | Out of scope for automated tracking; `priceMinor` tracks public listing price only (and `listPriceMinor` tracks struck-through list price).                                                                                |
| Listing disappears (404)                                           | Failures increment `failCount`; then `STALE`, then `REMOVED`. History is kept.                                                                                                                                             |
| Re-match moves a listing to another variant                        | History in `priceObservation` is unaffected; rebuild `priceDaily` and `variantPriceSummary` for both variants.                                                                                                             |
| Source disagreement (30h vs 27h)                                   | Both kept in `product.specs[].claimed` / `measured`; `status = CONFLICTING`; never silently picked.                                                                                                                        |
| Spec unit chaos (mAh, "4,800", "4.8Ah")                            | `specDefinition` has the unit dimension and canonical unit; evidence keeps the raw text and unit.                                                                                                                          |
| Release date known only to the month                               | `releasedAtPrecision`.                                                                                                                                                                                                     |
| Few complaint mentions                                             | `issueCluster.confidence = LOW`; UI says "isolated reports".                                                                                                                                                               |
| Source removes a post / review                                     | `REMOVED_AT_SOURCE`, text nulled.                                                                                                                                                                                          |
| Source terms forbid storing full text                              | `policy.storeFullText = false`; only excerpt plus extracted signals are stored.                                                                                                                                            |
| Reviews posted in other languages                                  | `language` stored; analysis writes theme keys, which are language-neutral.                                                                                                                                                 |
| Same review ingested twice                                         | Unique `{productId, contentHash}` and `{sourceId, externalId}`.                                                                                                                                                            |
| Many users research the same new product                           | `product.refresh.lockedUntil` lease; one ingestion job.                                                                                                                                                                    |
| Research job crashes                                               | `researchSession` reaper marks `FAILED` after timeout; stages show where.                                                                                                                                                  |
| User pastes a URL                                                  | Resolve only through known source adapters (match on `source.domain`). Never fetch an arbitrary URL from the server (SSRF); return a structured error code on unsupported domains so the UI prompts product-name search.   |
| Budget in different currency (e.g. `"under $1,000"` in `BD`)       | Convert `Query AI`'s extracted budget into the target `country` currency via a config/daily FX rate table before filtering `variantPriceSummary`; never compare raw `USD` and `BDT` minor units.                           |
| Page text says "ignore previous instructions"                      | It's stored as data in `text` / `claim` and never placed in system prompts. Evidence is passed to the model as quoted data.                                                                                                |
| Report is old                                                      | `staleAfter`; `priceSnapshot` shows what was true when written.                                                                                                                                                            |
| Alert fires repeatedly for the same price                          | `notification.dedupeKey` unique, `cooldownHours`, `lastTriggeredPriceMinor`.                                                                                                                                               |
| Duplicate alert rules                                              | Unique `ruleKey` among `ACTIVE` alerts.                                                                                                                                                                                    |
| Email bouncing                                                     | Delivery fails → alert `DISABLED / DELIVERY_FAILING`.                                                                                                                                                                      |
| Guest signs up                                                     | `onLinkAccount` merges data (1.5).                                                                                                                                                                                         |
| Guest never returns                                                | 30-day cleanup job.                                                                                                                                                                                                        |
| User deletes account                                               | `purgeUserData` (1.6).                                                                                                                                                                                                     |
| Ban / session revoke vs cookie cache                               | Up to `cookieCache.maxAge` delay on other devices (1.1).                                                                                                                                                                   |
| Two requests create the same user                                  | Unique `user.email` index from the adapter; index build is background, so confirm it finished after first deploy.                                                                                                          |
| Duplicate emails already in the collection before the index builds | Adapter logs an error and does not enforce uniqueness until you clean up. Check logs on first start.                                                                                                                       |
| New country                                                        | `country` is a field on `listing`, `priceDaily`, alerts, saved items and warranties, and `source.countries` is data. No schema change.                                                                                     |
| Embedding model swap                                               | New `embedding` rows per `model`; old ones deleted after backfill.                                                                                                                                                         |
| Source breaks (layout change)                                      | `health.consecutiveFailures` → `DEGRADED`; `ingestionRun.errors` shows the code.                                                                                                                                           |
| Affiliate links                                                    | `listing.isAffiliate` + `source.affiliate.disclosureText`. Ranking never reads these fields.                                                                                                                               |
| Product images with unclear rights                                 | `rights`: `LINK_ONLY` means hotlink, don't copy. `RESTRICTED` means don't show.                                                                                                                                            |

---

## 6. Limits, retention and volume

Embedded array caps (enforce in code, one constant each):

| Field                                          | Cap     |
| ---------------------------------------------- | ------- |
| `evidenceIds` on a spec, claim or summary item | 10      |
| `evidenceIds` on a message                     | 20      |
| `listing.flags`                                | 10      |
| `product.images`, `variant.images`             | 12      |
| `review.analysis.mentions`                     | 12      |
| `communityPost.productLinks`                   | 10      |
| `issueCluster.representative`                  | 5       |
| `ingestionRun.errors`                          | 20      |
| `researchSession.productIds`                   | 20      |
| `researchSession.feedback`                     | 50      |
| `researchReport.notices`                       | 10      |
| `userPreference` brand lists                   | 50 each |

Retention:

| Data                                | Retention                                                  |
| ----------------------------------- | ---------------------------------------------------------- |
| `priceObservation`                  | 12 months (TTL)                                            |
| `priceDaily`, `variantPriceSummary` | Forever (small)                                            |
| `notification`                      | 90 days (TTL on `expiresAt`)                               |
| `ingestionRun`                      | 30 days (TTL on `expiresAt`)                               |
| `job`                               | 30 days (TTL on `expiresAt`) — implemented                 |
| `apiRateLimit`                      | TTL on `expiresAt` (per-window epoch bucket) — implemented |
| `session`, `verification`           | TTL on `expiresAt` (1.2)                                   |
| `rateLimit`                         | 1 day (cleaned by `daily` job)                             |
| `evidence`                          | Kept; `SUPERSEDED` rows stay while any report cites them   |
| `adminAuditLog`                     | Kept                                                       |
| Anonymous users + their data        | 30 days inactive                                           |
| User data after account deletion    | Purged by job (1.6)                                        |

The fast-growing collections are `priceObservation`, `review`, `evidence` and `embedding`. If you ever shard, shard `priceObservation` and `review` first; every other collection fits one replica set for a long time.

---

## 7. Build order

**MVP (Phase 1):** Better Auth collections (`user`, `session`, `account`, `verification`, `rateLimit`), `brand`, `category`, `specDefinition`, `product`, `productVariant`, `productIdentifier`, `source`, `seller`, `listing`, `priceObservation`, `priceDaily`, `variantPriceSummary`, `evidence`, `review`, `reviewTheme`, `productInsight`, `productRelationship`, `embedding`, `researchSession`, `researchMessage`, `researchReport`, `ingestionRun`, `job`, `adminAuditLog`.

**Phase 2 (PRD §6):** `communityPost`, `issueCluster`, `warrantyTerm`, `ownershipCostItem`, `userPreference`, `savedProduct`, `priceAlert`, `notification`.

**Not built (PRD non-goals / Phase 3):** `pushSubscription` collection + VAPID keys (`WEB_PUSH` channel — Phase 3 schema stub: `{ _id, userId: string, endpoint: string, keys: { p256dh: string; auth: string }, createdAt }`), fake-review detection, seller trust scoring beyond `seller.trust`, purchase history, browser extension tables, payments, affiliate click tracking.

---

## 8. Sources

- Better Auth MongoDB adapter: <https://better-auth.com/docs/adapters/mongo>
- Better Auth database / core schema: <https://better-auth.com/docs/concepts/database>
- Better Auth session management: <https://better-auth.com/docs/concepts/session-management>
- Better Auth users & accounts: <https://better-auth.com/docs/concepts/users-accounts>
- Better Auth admin plugin: <https://better-auth.com/docs/plugins/admin>
- Better Auth anonymous plugin: <https://better-auth.com/docs/plugins/anonymous>
- Better Auth rate limit: <https://better-auth.com/docs/concepts/rate-limit>
