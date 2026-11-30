# Spec Delta: api-typed-infra

## Purpose

Ensures all API environment variables, module configuration, HTTP bootstrap settings, and error code mappings in `apps/api` are centrally validated with Zod and typed end-to-end without raw `process.env` reads.

## ADDED Requirements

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
