# BuyWise API (`apps/api`) — Agent Rules

Follow the root [AGENTS.md](../../AGENTS.md) and [docs/ARCHITECTURE.md](../../docs/ARCHITECTURE.md) as the single source of truth.

## Key API Rules

- **Layering:** `*.controller.ts` (thin HTTP + `StandardSchemaValidationPipe` with `@Body({ schema })` / `@Query({ schema })` from `@buywise/dtos/<module>`) → `domain/*.domain.ts` (pure business logic + short `withTransaction()`) → `repositories/` (`*.schema.ts`, `*.repository.ts` with atomic owner-scoped queries & `ClientSession`, `*.mapper.ts`).
- **Validation & Routing:** Use Zod schemas from `@buywise/dtos` only (never `class-validator`); use `z.stringbool()` for query booleans. Declare static routes before `:id` routes; set `@HttpCode(200)` on action `POST`s, `@HttpCode(202)` on async jobs, and `@HttpCode(204)` on `DELETE`.
- **NestJS 12 DI & Global Infra:** Never `import type` injected classes (only `import type` plain types like Express `Request`/`Response`); never use `Scope.REQUEST`. Register `AuthGuard`, `RateLimitGuard`, `StandardSchemaValidationPipe`, and `HttpExceptionFilter` via `APP_GUARD`/`APP_PIPE`/`APP_FILTER` with `useExisting`, and share `configureApp(app)` between `main.ts` and e2e tests.
- **Auth:** Mount Better Auth natively in `src/main.ts` via `toNodeHandler(auth)` on Express 5 (`bodyParser: false`, re-enabled after). Never use `@thallesp/nestjs-better-auth`.
- **Production:** Validate env via `ConfigModule.forRoot({ isGlobal: true, validate })` + `forRootAsync`, use `ConsoleLogger({ json: true, redact })`, set `trust proxy`, `keepAliveTimeout = 65_000` / `headersTimeout = 66_000`, and call `app.enableShutdownHooks()`.
- **Jobs & Rate Limiting:** Use the MongoDB-backed `job` queue (`/internal/jobs/tick|daily|weekly`) and Mongo-backed rate limiter. Never add Redis or BullMQ.
- **ESM & Testing:** This package is ESM (relative imports end in `.js`, use `import.meta.dirname` instead of `__dirname`, run via `nest`/`tsc` never `tsx`). Tests run on Vitest (`vi.fn()`, `pnpm --filter api test`).
- **Port:** `PORT=3001` in development (see root `.env.example`).
