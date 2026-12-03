# catalog/product-catalog Specification

## Purpose
Provides the authoritative catalog data layer for BuyWise: brands, hierarchical categories, specDefinitions, products, productVariants, productIdentifiers, and reproducible seed fixtures. All ingestion, pricing, research, and evidence modules depend on this catalog as their source of truth for product identity.

## Requirements

### Requirement: Brand slugs are globally unique and immutable after creation
Each brand SHALL have a globally unique, kebab-case slug that is set at creation and never changed. Brands use `RecordStatus` (`ARCHIVED` or `MERGED` on retirement) and are never hard-deleted.

#### Scenario: Duplicate brand slug is rejected
- **WHEN** an editor attempts to create a brand with a slug already used by an existing brand
- **THEN** the API returns a `409 Conflict` with error code `CONFLICT`

#### Scenario: Brand slug is not modifiable after creation
- **WHEN** an editor submits a `PATCH /v1/admin/brands/:id` request attempting to change `slug`
- **THEN** the API returns a `422 Unprocessable Entity` with error code `VALIDATION_ERROR`

### Requirement: Category tree enforces leaf-only product attachment
Products SHALL only be attachable to leaf categories (`isLeaf: true`). A category with child categories (`isLeaf: false`) is a branch and cannot hold products directly.

#### Scenario: Product cannot be attached to a branch category
- **WHEN** an editor attempts to create or update a product with a `categoryId` pointing to a category where `isLeaf` is `false`
- **THEN** the API returns a `422 Unprocessable Entity` with error code `VALIDATION_ERROR`

#### Scenario: Product may be attached to a leaf category
- **WHEN** an editor creates a product with a `categoryId` pointing to a category where `isLeaf` is `true`
- **THEN** the product is created and returns `201 Created`

### Requirement: SpecDefinitions are inherited from ancestor categories
A category's applicable specDefinitions (`GET /v1/spec-definitions?categoryId=<id>`) SHALL include global definitions (`categoryId: null`) plus all definitions belonging to the category and its `ancestorIds`. More specific categories override ancestor definitions on `key` collisions.

#### Scenario: Ancestor and global specDefinitions appear in category spec list
- **WHEN** a client requests `GET /v1/spec-definitions?categoryId=<leafId>` where an ancestor defines `ram` and global defines `weight_kg`
- **THEN** both `ram` and `weight_kg` appear in the returned list unless overridden by a closer category

#### Scenario: Leaf-category specDefinition overrides ancestor on key collision
- **WHEN** both an ancestor and the leaf category define a specDefinition with the same `key`
- **THEN** only the leaf category's definition is returned for that `key`

### Requirement: ProductVariant deduplication by canonical variantKey
Each `productVariant` within a product SHALL have a canonical `variantKey` derived from its normalized, sorted `options` (or `"default"` when no options exist). A duplicate `variantKey` within the same product SHALL be rejected.

#### Scenario: Duplicate variantKey in same product is rejected
- **WHEN** an editor attempts to create a `productVariant` whose canonical `variantKey` matches an existing variant of the same product
- **THEN** the API returns a `409 Conflict` with error code `CONFLICT`

#### Scenario: Same variantKey in different products is allowed
- **WHEN** two different products each have a variant with the same `variantKey`
- **THEN** both variants are created without conflict

### Requirement: ProductIdentifier uniqueness is scoped by type, normalized value, and scopeKey
`productIdentifier` SHALL normalize `GTIN` values (zero-padded to 14 digits) and uppercase/trim other identifier types, enforcing uniqueness via `{ type, value, scopeKey }` where `scopeKey` is `"GLOBAL"` for `GTIN`, `"BRAND:<brandId>"` for `MPN`/`MODEL_NUMBER`, or `"SOURCE:<sourceId>"` for `SKU`/`MARKETPLACE_ID`.

#### Scenario: Duplicate scoped identifier triggers conflict handling
- **WHEN** an editor adds an identifier with the same `{ type, value, scopeKey }` already assigned to another product
- **THEN** the MongoDB `11000` duplicate-key error is caught and returned as `409 Conflict` with `code: "CONFLICT"` and the conflicting identifier details (non-blocking conflict flagging for listings applies when listings exist in Phase 2)

#### Scenario: Identical identifier on the same product is idempotent
- **WHEN** an editor adds an identifier that already exists on the same product and variant
- **THEN** the existing identifier is returned without error

### Requirement: Product merge repoints dependent catalog records and logs an audit entry
When an editor calls `POST /v1/admin/products/:id/merge` with `{ intoId }`, the system SHALL atomically repoint all `productVariant` and `productIdentifier` records from the source product to `intoId`, set the source product's `status` to `MERGED` with `mergedIntoId: intoId`, and write a `PRODUCT_MERGE` entry to `adminAuditLog`.

#### Scenario: Merge moves variants and identifiers to target and logs audit
- **WHEN** an editor calls `POST /v1/admin/products/:id/merge` with `{ intoId }` and returns `200 OK`
- **THEN** all `productVariant` and `productIdentifier` documents referencing `:id` are updated to reference `intoId`
- **AND** the source product has `status: "MERGED"` and `mergedIntoId: intoId`
- **AND** an `adminAuditLog` entry with `action: "PRODUCT_MERGE"` is written atomically

#### Scenario: Merged product read returns redirect payload
- **WHEN** a client requests `GET /v1/products/:idOrSlug` for a product with `status: "MERGED"`
- **THEN** the API returns `200 OK` with `{ "redirectTo": "/p/<targetSlug>" }`

#### Scenario: Merge fails if source or target does not exist
- **WHEN** an editor calls `POST /v1/admin/products/:id/merge` with a non-existent source or `intoId`
- **THEN** the API returns `404 Not Found` with error code `NOT_FOUND`

### Requirement: Catalog read endpoints allow optional auth and admin endpoints require editor or admin role
Read endpoints under `/v1/brands`, `/v1/categories`, `/v1/spec-definitions`, and `/v1/products` SHALL use `@OptionalAuth()`. Write endpoints under `/v1/admin/*` SHALL require an authenticated user with role `"editor"` or `"admin"` (and `/v1/admin/audit` requires `"admin"`).

#### Scenario: Unauthenticated client can list categories and products
- **WHEN** an unauthenticated request is sent to `GET /v1/categories` or `GET /v1/products/:idOrSlug`
- **THEN** the API returns `200 OK`

#### Scenario: Unauthenticated or plain user cannot access admin CRUD endpoints
- **WHEN** an unauthenticated user or a user with role `"user"` sends `POST /v1/admin/products`
- **THEN** the API returns `401 Unauthorized` (if unauthenticated) or `403 Forbidden` (if role is `"user"`)

### Requirement: Seed fixtures are reproducible and idempotent
The seed runner SHALL produce identical catalog state on repeated runs by using upsert-by-natural-key semantics (never duplicate on re-run).

#### Scenario: Re-running seed does not duplicate brands, categories, products, or variants
- **WHEN** the seed runner is executed twice on the same database
- **THEN** the brand, category, specDefinition, product, and variant counts remain identical to after the first run

#### Scenario: Seed covers three device categories
- **WHEN** the seed runner completes
- **THEN** the database contains at least: 1 Smartphones leaf category with ≥5 products, 1 Laptops leaf category with ≥5 products, and 1 TWS & Headphones leaf category with ≥5 products (each product having ≥1 default variant)

### Requirement: Resolved specs persistence from evidence
The `catalog` module SHALL provide repository support for `EvidenceDomain` to atomically update resolved `specs` on `product` and `productVariant` documents whenever evidence is added or retracted.

#### Scenario: Product specs reflect resolved evidence
- **WHEN** `EvidenceDomain` resolves specs for a product
- **THEN** `product.specs` is updated with the resolved entries (`key`, `label`, `value`, `status`, `evidenceIds`, `claimed`, `measured`)
