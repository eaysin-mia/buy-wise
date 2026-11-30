# catalog/admin-audit-log Specification

## Purpose
Provides an immutable, append-only audit trail (`adminAuditLog` in `AdminModule`) for all catalog and platform moderation mutations. Every product merge, variant merge, catalog edit, manual rematch, evidence retraction, source change, and user moderation action is recorded for compliance and incident review.

## Requirements

### Requirement: Catalog and variant merges are recorded in adminAuditLog
Every successful `POST /v1/admin/products/:id/merge` or `POST /v1/admin/variants/:id/merge` SHALL atomically write an `adminAuditLog` entry with `action: "PRODUCT_MERGE"` or `"VARIANT_MERGE"`, `actorUserId`, `targetType`, `targetId`, `summary`, and `before`/`after` snapshots.

#### Scenario: Merge log entry is written atomically with the merge
- **WHEN** an editor successfully merges product A into product B
- **THEN** an `adminAuditLog` document exists with `action: "PRODUCT_MERGE"`, `targetType: "PRODUCT"`, `targetId: B`, `actorUserId: <editor's userId>`, `before`, `after`, and a UTC `createdAt` timestamp

#### Scenario: Failed merge does not produce a log entry
- **WHEN** a product merge fails (e.g., target not found)
- **THEN** the transaction rolls back and no `adminAuditLog` entry is written

### Requirement: Catalog edits and user moderation actions are recorded in adminAuditLog
Catalog edits (`CATALOG_EDIT`), manual rematches (`LISTING_REMATCH`), evidence retractions (`EVIDENCE_RETRACT`), source changes (`SOURCE_CREATE`, `SOURCE_UPDATE`, `SOURCE_DISABLE`), and user moderation (`USER_BAN`, `USER_UNBAN`, `USER_ROLE_CHANGE`) SHALL be recordable through `AdminAuditLogService` using `AdminAction` and `AuditTargetType` enums.

#### Scenario: Audit entry validates action and targetType enums
- **WHEN** a service writes an audit log entry via `AdminAuditLogService`
- **THEN** `action` matches `AdminAction` and `targetType` matches `AuditTargetType`

### Requirement: adminAuditLog entries are immutable and queryable by admin
No API endpoint or repository method SHALL allow updating or deleting an existing `adminAuditLog` document. `GET /v1/admin/audit` SHALL be restricted to `"admin"` role users and support filtering by `targetType`, `targetId`, `actorUserId`, and cursor pagination ordered by `createdAt` descending.

#### Scenario: Repository exposes only append and read operations
- **WHEN** inspecting `AdminAuditLogRepository`
- **THEN** only `create()` and `findMany()` exist; no `update()` or `delete()` methods are provided

#### Scenario: Admin can query audit log with cursor pagination
- **WHEN** an admin queries `GET /v1/admin/audit?actorUserId=<id>&limit=20`
- **THEN** the response returns `{ items, nextCursor }` ordered by `createdAt` descending
