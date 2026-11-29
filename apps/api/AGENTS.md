# BuyWise API (`apps/api`) — Agent Rules

Follow the root [AGENTS.md](../../AGENTS.md) and [docs/ARCHITECTURE.md](../../docs/ARCHITECTURE.md) as the single source of truth.

## Key API Rules

- **Layering:** `*.controller.ts` (thin HTTP + `ZodValidationPipe` with `@buywise/dtos/<module>`) → `domain/*.domain.ts` (pure business logic + `withTransaction()`) → `repositories/` (`*.schema.ts`, `*.repository.ts` with `ClientSession`, `*.mapper.ts`).
- **Validation:** Use Zod schemas from `@buywise/dtos` only. Never use `class-validator`.
- **Auth:** Mount Better Auth natively in `src/main.ts` via `toNodeHandler(auth)` on Express 5 (`bodyParser: false`, re-enabled after). Never use `@thallesp/nestjs-better-auth`.
- **Jobs & Rate Limiting:** Use the MongoDB-backed `job` queue (`/internal/jobs/tick|daily|weekly`) and Mongo-backed rate limiter. Never add Redis or BullMQ.
- **ESM & Testing:** This package is ESM (`relative imports end in .js`, use `import.meta.dirname` instead of `__dirname`). Tests run on Vitest (`vi.fn()`, `pnpm --filter api test`).
- **Port:** `PORT=3001` in development (see root `.env.example`).
