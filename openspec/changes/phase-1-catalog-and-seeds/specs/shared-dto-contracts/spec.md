# Spec Delta

## ADDED Requirements

### Requirement: Root DTO package exports slug, ObjectId, cursor pagination, and catalog/admin enums
The `@buywise/dtos` root package SHALL export `SlugSchema`, `ObjectIdStringSchema`, `CursorPaginationQuerySchema`, and the `DATA_MODEL.md` §3 catalog and admin enums, while `@buywise/dtos/catalog` and `@buywise/dtos/admin` export module-specific DTOs.

#### Scenario: SlugSchema accepts valid kebab-case values and rejects invalid ones
- **WHEN** `SlugSchema.safeParse("samsung-galaxy-s25-ultra")` is called
- **THEN** validation succeeds; `"Samsung Galaxy"` or `"SAMSUNG"` fails validation

#### Scenario: ObjectIdStringSchema validates 24-hex ObjectId strings
- **WHEN** `ObjectIdStringSchema.safeParse("65f1a2b3c4d5e6f7a8b9c0d1")` is called
- **THEN** validation succeeds; `"not-an-id"` fails validation

#### Scenario: Subpath exports @buywise/dtos/catalog and @buywise/dtos/admin resolve cleanly
- **WHEN** an API module or web feature imports from `@buywise/dtos/catalog` or `@buywise/dtos/admin`
- **THEN** TypeScript and runtime ESM resolution succeed with full Zod schemas and `z.infer` types

### Requirement: Cursor-based pagination replaces offset pagination in root DTOs
The `@buywise/dtos` root package SHALL export `CursorPaginationQuerySchema` (`limit`, `cursor`) and `createCursorPaginatedSchema()` matching `API_SPEC.md` §1, without keeping legacy offset-based `PaginationQuerySchema`.

#### Scenario: CursorPaginationQuerySchema validates limit and optional opaque cursor
- **WHEN** `CursorPaginationQuerySchema.safeParse({ limit: "20", cursor: "abc123" })` is called
- **THEN** validation succeeds with `limit: 20` and `cursor: "abc123"`
