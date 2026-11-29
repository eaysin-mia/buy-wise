# BuyWise API (`apps/api`)

NestJS 12 (ESM, Express 5) backend for BuyWise. See the root [README.md](../../README.md) and [docs/ARCHITECTURE.md](../../docs/ARCHITECTURE.md) for full setup and architecture details.

## Commands

Run from the repository root or with `--filter api`:

```bash
pnpm --filter api dev        # Watch mode (reads .env, PORT=3001)
pnpm --filter api build      # Build to dist/
pnpm --filter api typecheck  # TypeScript check
pnpm --filter api lint       # oxlint --type-aware
pnpm --filter api test       # Vitest unit tests
pnpm --filter api test:e2e   # Vitest e2e tests
```
