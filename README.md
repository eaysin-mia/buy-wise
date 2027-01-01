# BuyWise

BuyWise is an evidence-grounded product research platform for smartphones,
laptops, and headphones. It connects product names, model numbers, and URLs to
catalog variants, seller listings, price history, reviews, and sourced
evidence so users can compare trade-offs without relying on unverified AI
claims.

The repository implements product search and URL ingestion, variant-aware
matching, seller and price-history views, evidence-grounded AI reports,
alternative and follow-up workflows, watchlists and price alerts,
authentication, and user preferences.

**Live demo:** Not publicly verified. No live demo URL is included until a
deployed URL is confirmed.

## Architecture

BuyWise is a Turborepo monorepo:

- `apps/web`: Next.js 16 and React 19 App Router frontend with Tailwind CSS,
  shared UI components, and TanStack Query.
- `apps/api`: NestJS modular monolith with controller, application, domain,
  private repository, infrastructure, and system layers.
- MongoDB 8 with Mongoose: catalog, variants, evidence, listings, price history,
  application state, Better Auth collections, and MongoDB-backed jobs.
- `packages/dtos`: shared Zod schemas and inferred TypeScript contracts.
- `packages/ui`: shared presentational components and design tokens.
- Better Auth: native API mounting, anonymous and registered sessions,
  email/password and Google OAuth authentication, and role-aware access.
- Search and LLM providers: replaceable search, primary LLM, fallback LLM,
  embedding, and email capability adapters.
- Vercel: static schedules invoke protected internal API routes.

## Scheduled Work

Vercel invokes the existing MongoDB job endpoints:

- `tick`: every 15 minutes.
- `daily`: every day at 03:00 UTC.

Both routes require `INTERNAL_JOB_SECRET`. The API also accepts the matching
Bearer credential for Vercel schedule calls. MongoDB jobs use atomic leases,
expired-lease recovery, retries, backoff, and skip outcomes. Scheduled start
and finish logs record request ID, duration, work counts, retry count, outcome,
and privacy-safe attributes without credentials or private work content.

## AI Quality Evaluation

The deterministic evaluation is live-provider-free by default:

```bash
pnpm --filter api eval:ai
```

- Fixtures: `apps/api/test/evaluation/fixtures/golden.json`
- Thresholds: `apps/api/test/evaluation/fixtures/thresholds.json`
- JSON report: `apps/api/.evaluation/ai-quality-report.json`
- Documentation: `docs/AI_EVALUATION.md`

Blocking rules cover matching false-positive rate, unsupported claims, suite
pass rate, matching accuracy, evidence coverage, JSON/schema pass rate, and
provider success. The suite currently passes 20 evaluation tests.

### Honest Metrics

The following values are deterministic fixture metrics, not real-world
production accuracy:

- Matching accuracy: `100%`
- Evidence coverage: `85%`
- Unsupported claim fixture count: `0`
- Provider success fixture: `100%`

P50/P95 latency and provider cost are unavailable until real observations are
measured. User count, uptime, alert delivery, real matching accuracy, real
evidence coverage, search success, and business impact are not measured.
Browser extension and image search are outside the current implementation
scope.

## Quick Start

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
GOOGLE_CLIENT_ID="<Google OAuth web client ID>"
GOOGLE_CLIENT_SECRET="<Google OAuth web client secret>"
INTERNAL_JOB_SECRET="your-internal-job-secret"
GEMINI_API_KEY="your-gemini-key"

# apps/web/.env.local
API_URL="http://localhost:3001"           # NestJS backend URL for api-server.ts & Next.js rewrites
```

> In `NODE_ENV=development`, email verification and password reset links are logged to the API console instead of sending via Brevo/Resend.

Google credentials are required for every non-test API runtime. Register
`http://localhost:3000/api/auth/callback/google` and the exact production
callback (`https://<your-domain>/api/auth/callback/google`) in Google Cloud
Console. Preview sign-in requires a stable, registered preview origin; see
[`docs/ENV_REFERENCE.md`](docs/ENV_REFERENCE.md) for setup and manual smoke-test
steps. Keep the client secret in the API environment only.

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
- **[`docs/AI_EVALUATION.md`](docs/AI_EVALUATION.md)**: deterministic fixtures, thresholds, metrics, privacy constraints, and live smoke testing.
- **[`docs/ENV_REFERENCE.md`](docs/ENV_REFERENCE.md)**: environment variables and Vercel scheduler deployment configuration.
