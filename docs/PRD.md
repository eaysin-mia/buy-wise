# BuyWise — Product Requirements Document (`docs/PRD.md`)

**Version:** 1.0 · **Platform:** Web Application  
**Purpose:** Evidence-backed product research, price intelligence, review analysis, and personalized trade-off synthesis.

For technical implementation, refer to:

- Architecture & pipelines: [`docs/ARCHITECTURE.md`](file:///home/eaysin/workspace/buy-wise/docs/ARCHITECTURE.md)
- Database schema & enums: [`docs/DATA_MODEL.md`](file:///home/eaysin/workspace/buy-wise/docs/DATA_MODEL.md)
- REST API endpoints: [`docs/API_SPEC.md`](file:///home/eaysin/workspace/buy-wise/docs/API_SPEC.md)
- UI tokens & components: [`docs/DESIGN.md`](file:///home/eaysin/workspace/buy-wise/docs/DESIGN.md)

---

## 1. Product Vision & Core Principle

BuyWise consolidates fragmented product research (manufacturer specs, retailer prices, price history, customer/professional reviews, community discussions, and warranty terms) into one evidence-grounded platform.

**Core Principle:** AI sits on top of structured, verified evidence—never replacing it. BuyWise never declares a universal "best product"; instead, it presents structured evidence, trade-offs, and personalized fit (`BUY_NOW`, `WAIT`, `CONSIDER_ALTERNATIVES`, `INSUFFICIENT_DATA`).

### Non-Goals (v1)

- Selling products directly or processing payments.
- Guaranteeing future prices or declaring any product objectively "best".
- Claiming reviews are fake without sufficient evidence.
- Fabricating missing specifications or treating AI prose as verified fact.
- Scraping arbitrary websites or supporting every category/country on day one.

---

## 2. Target Users & Core Journeys

| Persona / Mode                  | Input                                                               | System Output                                                                                                                          |
| :------------------------------ | :------------------------------------------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------- |
| **Casual / Product Research**   | Product name/model/URL (`"Sony WH-1000XM5"`)                        | Canonical product, variant listings, specs, price history, review sentiment, alternatives, sourced report.                             |
| **Quick Answer (`QUICK`)**      | Short factual/price lookup (`"XM5 price in BD"`)                    | Fast synchronous (`200`) response from fresh cached data or lightweight lookup without full 9-stage pipeline.                         |
| **Compare Products**            | 2–3 products/variants                                               | Side-by-side normalized specs, prices, sentiment, recurring issues, warranty, TCO, trade-offs (no winner banner).                      |
| **Requirements Search**         | Natural language (`"Laptop for Docker under $1,000, good battery"`) | Query AI extracts category, budget, hard constraints, soft preferences, and priorities; returns matching products with fit/trade-offs. |
| **Alternative Explorer**        | Target product (`"Dyson V15"`)                                      | Cheaper, similar, premium, successor, and competitor models with price delta, similarities, differences, and trade-offs.               |
| **Monitor Product** _(Phase 2)_ | Target price / % drop, country, sellers                             | Periodic checks; notifies user when target is met.                                                                                     |
| **Deep Research** _(Phase 2)_   | Deep research trigger                                               | Expanded multi-source pass across specs, reviews, community, lifecycle, warranty, and TCO.                                             |

---

## 3. Functional Requirements

### 3.1 Authentication & Access

- Support email/password, OAuth (Google/GitHub — enabled per environment via Better Auth OAuth plugin), email verification, password reset, session management, and account deletion.
- Basic research and search work without registration (via anonymous guest sessions); saved items, watchlists, and alerts require a verified non-anonymous account.

### 3.2 Search & Natural Language Query Understanding

- Search by product name, model number, brand, category, whitelisted product URL, or natural-language requirements (image search is Phase 3+).
- Query AI extracts: `category`, `brand`, `model`, `budget`, `currency`, `country`, `intended use`, `required features` (hard constraints), `preferred features` (soft preferences), `excluded features`, and `priorities`.
- **Clarifying questions (ambiguous queries only):** When a `NATURAL_LANGUAGE` query is missing key constraints (e.g. `"best laptop"` without budget or use case), Query AI may pause in `NEEDS_CLARIFICATION` with 1–3 skippable quick-tap questions (max 1 turn). Never block specific product names, model numbers, or URLs with clarification prompts, and never count `NEEDS_CLARIFICATION` against the user's research quota until research actually starts.

### 3.3 Product Identification & Entity Resolution

- Resolve canonical products using GTIN/UPC/EAN, MPN, model number, SKU, brand, name, and spec similarity.
- Distinguish variants (`color`, `storage`, `ram`, `size`, `capacity`, `region`, `connectivity`, `material`, `bundle`). Every product has at least one default variant.
- Classify listing matches as: `SAME_PRODUCT`, `DIFFERENT_VARIANT`, `DIFFERENT_GENERATION`, `BUNDLE`, `REFURBISHED_OR_USED`, or `INSUFFICIENT_INFO`, retaining supporting evidence.

### 3.4 Product, Seller & Price Intelligence

- **Product pages** show: name, brand, category, release date (with precision), generation, variants, normalized specs, official URL, rights-checked images, availability, and warranty.
- **Seller listings** track: seller name/type, item price, shipping, estimated total (when shipping is known), currency, condition (`NEW`, `OPEN_BOX`, `REFURBISHED`, `USED`), availability, seller URL, affiliate-converted click path (`/v1/out/:listingId`), warranty, return policy, and `lastCheckedAt`.
- **Condition alternatives (Open-Box / Refurbished / Second-Hand):** All `OPEN_BOX`, `REFURBISHED`, and `USED` listings are excluded from the `NEW` headline price/statistics and listed separately as **Condition Alternatives** alongside savings vs. the lowest `NEW` offer, condition, warranty/return notes, and `USED_OR_REFURBISHED` warning signals.
- **Price intelligence** computes (within same currency/condition): current lowest, historical low/high, average, median, 7d/30d/90d trends, and `PriceStatus` (`AT_HISTORICAL_LOW`, `NEAR_LOW`, `TYPICAL`, `ABOVE_TYPICAL`, `INSUFFICIENT_DATA`).
- **Price alerts** _(Phase 2)_: Target price, % drop, or back-in-stock, filtered by seller, country, and condition. Notifications respect the user's channel preferences (`userPreference.notifications`). Phase 2 channels: `EMAIL` and `IN_APP`. `WEB_PUSH` deferred to Phase 3 (requires `pushSubscription` collection + VAPID keys).
- **Personal preferences** _(Phase 2)_: Editable `budgetSensitivity`, `longevityPreference`, `repairabilityImportance`, `warrantyImportance`, `localSellerPreference`, `premiumPreference`, `preferredBrandIds`, `avoidedBrandIds`, and notification channels (`userPreference`).

### 3.5 Reviews, Recurring Issues & Community

- Collect customer & professional review metadata/excerpts with rating (normalized to 0–5), variant, date, verified-purchase flag, and source.
- Extract language-neutral sentiment (`POSITIVE`, `NEGATIVE`, `MIXED`, `NEUTRAL`) and themes (`comfort`, `battery`, `performance`, `durability`, `software`, `customer_support`, `build_quality`, `value`, `usability`, etc.).
- **Recurring issues** _(Phase 2)_: Cluster complaints with counts and prevalence %; low-count clusters must be labeled `"Isolated reports"`, never universal defects.
- **Professional vs. Community:** Separate professional measurements/verdicts from customer reviews and clearly label community posts _(Phase 2)_ as community opinion.

### 3.6 Alternatives, Specifications & Conflict Resolution

- **Alternatives:** Categorize by relationship (`SUCCESSOR`, `ALTERNATIVE`, `ACCESSORY`, `BUNDLE_CONTAINS`) and computed `PricePosition` (`CHEAPER`, `SIMILAR`, `PREMIUM`). Explain similarities, differences, price delta, advantages, and trade-offs.
- **Specifications:** Normalize units (e.g., `4,800 mAh` vs `4.8 Ah`) via `specDefinition` while preserving original source text/units.
- **Conflict resolution:** When reliable sources disagree (e.g., manufacturer claims `30h` vs independent test `27h`), never silently pick one—display both `claimed` and `measured` with testing context.

### 3.7 Suspicious Listing Detection

- Flag anomalies (`UNUSUALLY_LOW_PRICE`, `SPEC_MISMATCH`, `VARIANT_MISMATCH`, `REGION_MISMATCH`, `SELLER_IDENTITY_UNCLEAR`, `USED_OR_REFURBISHED`, `MISSING_WARRANTY`, `ABNORMAL_LISTING_DATA`, `PRICE_PARSE_ANOMALY`).
- Present strictly as neutral **warning signals**, never fraud accusations.

### 3.8 Evidence, Reliability, Freshness & Localization

- Every factual claim links to an `evidence` record with `source`, `url`, `observedAt`, `claim`, `claimKind` (`SOURCE_CLAIM`, `INDEPENDENT_MEASUREMENT`, `USER_OPINION`, `COMMUNITY_OPINION`, `SYSTEM_OBSERVATION`, `AI_DERIVED`), and `confidence`.
- Display `lastCheckedAt` timestamps and warn users when data is stale. Distinguish whether the retailer/source page itself reported a date (`capturedAtKnown: boolean` — show `unknown` when undated) from when BuyWise last checked it (`lastCheckedAt`).
- Emit deterministic, code-generated `NoticeCode` warnings (`PRICES_UNDATED`, `NO_LOCAL_LISTINGS`, `HARD_CONSTRAINT_UNVERIFIED`, `PRICE_RISE`, `STALE_DATA`, `SOURCE_SKIPPED`, `LISTING_NEEDS_REVIEW`, `THIN_EVIDENCE`) whenever data gaps or anomalies occur.
- **Freshness-gated reuse & delta-only refresh:** When another user already researched a product within its freshness window, reuse constant/slow-changing DB records (canonical specs, identity, existing analyzed reviews) and only re-research volatile data (prices, availability, shipping, new reviews) that is past its freshness threshold (e.g. `6h` for prices/stock, `7d` for reviews, `30d` for specs).
- **Localization & Language Matching:** Multi-country and multi-currency by design (MVP default: `BD` / `BDT`, stored in integer minor units). Detect user input language (`English`, `Bangla`, or `Banglish`) and respond in the matching language while keeping schema keys and enums in English.

### 3.9 Total Cost of Ownership, Warranty & Lifecycle _(Phase 2)_

- **TCO:** Compute `purchase + accessories + subscriptions + maintenance + consumables + replacement costs` over a user-selected horizon (or state what is missing).
- **Warranty:** Track `MANUFACTURER`, `OFFICIAL_DISTRIBUTOR`, and `SELLER` warranties by country, plus return windows.
- **Lifecycle:** Track release date, current generation, successor/predecessor, and discontinued status.

---

## 4. AI Architecture & Hallucination Protection

- **4 Deterministic Prompt Pipelines** + **1 Conversational Follow-up Agent** (no autonomous multi-agent sprawl):
  1. `query-ai`: Parses natural-language input into structured constraints and priorities.
  2. `review-analyzer`: Extracts themes, sentiment, and issue clusters from review excerpts.
  3. `alternative-engine`: Explains trade-offs and deltas between candidate alternatives.
  4. `research-synthesizer`: Generates the structured buying report from verified records.
  5. `conversational-agent`: Answers follow-up questions grounded strictly in stored session evidence.
- **Typed Block Contract & Evidence Gate (mandatory, enforced in code):**
  - The AI never returns raw unformatted prose paragraphs; it populates typed response **blocks** (`clarify`, `verdict`, `summary`, `price`, `sellers`, `specs`, `conflict`, `issues`, `alternatives`, `fit`, `notice`, `sources`, `followups`).
  - The AI must never invent prices, specs, counts, availability, or warranty terms—code injects all numbers via typed value tokens (`{{money:...}}`, `{{count:...}}`, `{{spec:...}}`) from verified DB records.
  - Any AI statement without a supporting `evidenceId` is marked `support: UNVERIFIED` and rendered as `"Information not verified"`.
  - Users can steer recommendations on candidate/alternative cards with `NOT_INTERESTED` and `MORE_LIKE_THIS` feedback actions.
- **Recommendation Logic:** Filter by hard constraints (budget, compatibility, required features) → normalize attributes → weight soft preferences → validate evidence → compute trade-offs → generate explanation.

---

## 5. Security, Trust & Monetization

- **Prompt Injection Isolation:** External web/review text is untrusted data. Never concatenate into system prompts; pass as quoted data and validate outputs with Zod.
- **SSRF & Scraping Safety:** All outbound fetches go through `SafeFetcher` (domain allowlist, `robots.txt`, rate limits, private IP blocklist).
- **Editorial Independence & Affiliate Link Conversion:** Every user-clickable outbound product/seller link routes through `/v1/out/:listingId` and is converted into an affiliate link when the listing's `source.affiliate.enabled` is true (falling back to `canonicalUrl` otherwise). Affiliate links (`listing.isAffiliate`) must be clearly disclosed and must never influence ranking, verdicts, or analysis.

---

## 6. Release Scope

### MVP (Phase 1)

- Product search (name, model, category, whitelisted URL, natural language)
- Canonical product identification & variant resolution
- Product page (overview, sellers, current prices, basic price history, normalized specs, spec conflicts, customer review analysis, alternatives, evidence citations)
- Side-by-side comparison (up to 3 variants)
- Progressive AI research report + evidence-grounded follow-up chat
- Launch categories: **Smartphones**, **Laptops**, **TWS & Headphones (Audio)**

### Phase 2

- Watchlist, saved products, price alerts, notifications, and personal preferences
- Deep research mode & community post analysis
- Recurring issue clustering (`issueCluster`)
- Country-specific warranty analysis, product lifecycle tracking, and TCO calculator

### Phase 3 (Future)

- Expanded countries, retailers, and categories
- Browser extension ("Research this product" on any retailer page)
- Image-based product search
- Purchase history & personalized buying patterns

---

## 7. Success Metrics (Derivable from MongoDB)

- **Research Quality:** % of claims with `evidenceId`, product matching accuracy, spec extraction accuracy, price accuracy, source freshness / stale data %.
- **User Value:** Research completion rate, comparison usage, saved products, repeat research, watchlist & alert usage.
- **System Health:** Research latency, source failure rate, AI failure rate (429s/parse errors).
