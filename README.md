# BuyWise

> Evidence-grounded product research, price intelligence, review analysis, and personalized trade-off synthesis.

---

## Quick Start for Developers

### Prerequisites

- **Node.js** `24.x`
- **pnpm** `9+`
- **MongoDB `8.0`** replica set (e.g., MongoDB Atlas Free M0 — required for Better Auth and `withTransaction()`; **no Redis or BullMQ**)
- **Gemini API Key** (Google AI Studio free tier; optional OpenAI-compatible fallback such as Groq or OpenRouter)

### Environment Setup

Copy `.env.example` into `apps/api/.env` and `apps/web/.env.local` as needed:

```bash
# apps/api/.env
NODE_ENV=development
PORT=3001
MONGODB_URI="mongodb+srv://<username>:<password>@cluster0.mongodb.net/buywise?retryWrites=true&w=majority"
BETTER_AUTH_SECRET="your-32-byte-base64-or-hex-secret"
BETTER_AUTH_URL="http://localhost:3000"   # Public web origin (cookies & verification links)
WEB_ORIGIN="http://localhost:3000"        # Allowed CORS / trustedOrigins
INTERNAL_JOB_SECRET="your-internal-job-secret"
GEMINI_API_KEY="your-gemini-key"

# apps/web/.env.local
API_URL="http://localhost:3001"           # NestJS backend URL for api-server.ts & Next.js rewrites
```

> In `NODE_ENV=development`, email verification and password reset links are logged to the API console instead of sending via Brevo/Resend.

### Installation & Commands

```bash
# Install dependencies across all workspaces
pnpm install

# Run all apps in watch mode
pnpm dev

# Build all apps and packages
pnpm build

# Lint, typecheck, and test across workspace
pnpm lint
pnpm typecheck
pnpm test
```

## AI Quality Evaluation

Run the deterministic, mocked AI quality suite:

```bash
pnpm --filter api eval:ai
```

The normal command never calls a live provider or external website. JSON
output is written to `.evaluation/ai-quality-report.json`. See
[`docs/AI_EVALUATION.md`](docs/AI_EVALUATION.md) for fixture format,
thresholds, metrics, privacy rules, live smoke testing, and safe prompt/model
updates.

---

## Architecture at a Glance

BuyWise is a Turborepo (`2.11+`) monorepo on a zero-cost stack:

- **`apps/web`**: Next.js `16.4.x` (App Router), React `19`, Tailwind CSS `v4.3.x`, `@workspace/ui` (`components/`, `features/`), TanStack Query v5 (`features/<module>/lib/api.ts`, `features/<module>/hooks/{queries.ts,mutations.ts}`, `features/<module>/utils/`). Communicates with `apps/api` via `lib/api-server.ts` (`server-only`) and same-origin `/api/*` + `/v1/*` rewrites (`lib/api-client.ts`).
- **`apps/api`**: NestJS `12.6.x` (ESM, Express 5), Mongoose (`MongoDB 8.0`), native Better Auth `1.7.28` (`toNodeHandler`), Mongo-backed `job` queue, and deterministic Gemini AI pipelines with the Evidence Gate.
- **`packages/dtos`** (`@buywise/dtos`): Shared Zod schemas, `z.infer` DTO types, enums, and error codes with subpath exports (`@buywise/dtos/<module>`).
- **`packages/ui`** (`@workspace/ui`): Shared shadcn/ui (`base-nova` / Base UI), ReUI, Better Auth UI, chat primitives, and Tailwind v4 theme tokens (`src/styles/globals.css`).
- **`packages/typescript-config`** (`@buywise/typescript-config`): Shared `tsconfig` bases.

---

## Documentation Map

### Root Operational Files

- **[`AGENTS.md`](AGENTS.md)**: Universal agent rules, layer boundaries, coding standards, and Definition of Done.
- **[`PLAN.md`](PLAN.md)**: Phased implementation checklist and roadmap.
- **[`.env.example`](.env.example)**: Environment variables template.

### Blueprint Specifications (`docs/`)

- **[`docs/PRD.md`](docs/PRD.md)**: Product requirements, user journeys, Evidence Gate, release scope, and metrics.
- **[`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)**: System architecture, Better Auth native mount, `job` queue, ingestion security, and free-tier guardrails.
- **[`docs/DATA_MODEL.md`](docs/DATA_MODEL.md)**: MongoDB collections, indexes, TTLs, Better Auth integration, and edge cases.
- **[`docs/API_SPEC.md`](docs/API_SPEC.md)**: REST endpoints (`/v1/*`, `/api/auth/*`, `/internal/*`), auth levels, rate limits, and idempotency.
- **[`docs/DESIGN.md`](docs/DESIGN.md)**: Design tokens, UI component inventory, route map, and accessibility rules.
