# BuyWise — Environment & Credentials Reference (`docs/ENV_REFERENCE.md`)

Complete reference for all environment variables validated by [`apps/api/src/infra/env.ts`](../apps/api/src/infra/env.ts) and [`apps/web/lib/env.ts`](../apps/web/lib/env.ts), along with where to obtain production credentials and deploy checklists.

> **Security rule:** Never commit real secrets to git. Use [`.env.example`](../.env.example) as a local template for `apps/api/.env` and `apps/web/.env.local`. Never read `process.env` outside the validated env modules.

---

## 1. Backend (`apps/api`) Environment Variables

Validated at startup by `apiEnvSchema` in [`apps/api/src/infra/env.ts`](../apps/api/src/infra/env.ts).

### Core & Server

| Variable      | Type / Default                                                      | Prod Required | Description & Where to Obtain                                                                                                                                                        |
| :------------ | :------------------------------------------------------------------ | :------------ | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NODE_ENV`    | `'development' \| 'test' \| 'production'` (default `'development'`) | **Yes**       | Set to `production` in deployed environments. Enables production cookie security, JSON logging, and enforces `BETTER_AUTH_SECRET` length.                                            |
| `PORT`        | Positive integer (default `3001`)                                   | No            | HTTP listen port. Cloud Run injects `PORT` automatically.                                                                                                                            |
| `MONGODB_URI` | String (default `'mongodb://localhost:27017/buywise'`)              | **Yes**       | **MongoDB Atlas** ([cloud.mongodb.com](https://cloud.mongodb.com)) M0 3-node replica set URI (`mongodb+srv://...`). Replica set is required for Better Auth and `withTransaction()`. |

### Authentication & CORS (Better Auth)

| Variable             | Type / Default                                | Prod Required | Description & Where to Obtain                                                                                       |
| :------------------- | :-------------------------------------------- | :------------ | :------------------------------------------------------------------------------------------------------------------ |
| `BETTER_AUTH_SECRET` | String, **min 32 chars in production**        | **Yes**       | Signs Better Auth sessions/tokens. Generate locally with `openssl rand -base64 32`.                                 |
| `BETTER_AUTH_URL`    | Valid URL (default `'http://localhost:3000'`) | **Yes**       | Public **web** origin URL (e.g. `https://buywise.example.com`) used for cookies and email verification/reset links. |
| `WEB_ORIGIN`         | String (default `'http://localhost:3000'`)    | **Yes**       | Allowed CORS origin and Better Auth `trustedOrigins`. Match your public web domain.                                 |

### Internal Scheduler Jobs

| Variable              | Type / Default  | Prod Required | Description & Where to Obtain                                                                                                                                  |
| :-------------------- | :-------------- | :------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `INTERNAL_JOB_SECRET` | Optional string | **Yes**       | Shared secret required in the `x-internal-secret` header for `POST /internal/jobs/tick` and `POST /internal/jobs/daily`. Generate with `openssl rand -hex 32`. |

### AI / LLM Providers

| Variable                | Type / Default                                                 | Prod Required                                      | Description & Where to Obtain                                                                                                                                      |
| :---------------------- | :------------------------------------------------------------- | :------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `LLM_PRIMARY_PROVIDER`  | `'GEMINI' \| 'OPENROUTER'` (default `'GEMINI'`)                | **Yes**                                            | Selects the primary `LlmPort` implementation in `LlmRouterService`.                                                                                                |
| `LLM_FALLBACK_PROVIDER` | `'OPENROUTER' \| 'OPENAI_COMPATIBLE'` (default `'OPENROUTER'`) | Recommended                                        | Selects the secondary `LlmPort` fallback when the primary fails or hits rate limits.                                                                               |
| `GEMINI_API_KEY`        | Optional string                                                | **Yes** (if primary is `GEMINI` or for embeddings) | **Google AI Studio** ([aistudio.google.com/apikey](https://aistudio.google.com/apikey)). Also powers `LlmRouterService.embed()` (embeddings never cross-fallback). |
| `OPENROUTER_API_KEY`    | Optional string                                                | Recommended (if using OpenRouter)                  | **OpenRouter** ([openrouter.ai/settings/keys](https://openrouter.ai/settings/keys)).                                                                               |
| `OPENROUTER_MODEL`      | String (default `'nvidia/nemotron-3.5-super-vl:free'`)         | No                                                 | Model identifier passed to OpenRouter.                                                                                                                             |
| `FALLBACK_LLM_API_KEY`  | Optional string                                                | Optional                                           | API key for `OPENAI_COMPATIBLE` fallback (e.g. **Groq** at [console.groq.com/keys](https://console.groq.com/keys) or Cloudflare Workers AI).                       |
| `FALLBACK_LLM_BASE_URL` | Valid URL (default `'https://api.groq.com/openai/v1'`)         | Optional                                           | OpenAI-compatible base URL.                                                                                                                                        |
| `FALLBACK_LLM_MODEL`    | String (default `'llama-3.3-70b-versatile'`)                   | Optional                                           | Model identifier for the `OPENAI_COMPATIBLE` provider.                                                                                                             |

### Web Discovery Search

| Variable          | Type / Default                              | Prod Required | Description & Where to Obtain                                                                                                   |
| :---------------- | :------------------------------------------ | :------------ | :------------------------------------------------------------------------------------------------------------------------------ |
| `SEARCH_PROVIDER` | `SearchProviderSchema` (default `'TAVILY'`) | **Yes**       | Active `SearchPort` implementation.                                                                                             |
| `TAVILY_API_KEY`  | Optional string                             | **Yes**       | **Tavily** ([app.tavily.com](https://app.tavily.com)). Free tier provides 1,000 monthly credits for web search and `extract()`. |

### Transactional Email & Push Notifications

| Variable            | Type / Default                               | Prod Required                      | Description & Where to Obtain                                                                                                                                                                                                 |
| :------------------ | :------------------------------------------- | :--------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `EMAIL_PROVIDER`    | `'RESEND' \| 'BREVO'` (default `'RESEND'`)   | **Yes**                            | Selects the active `EmailPort` implementation in `InfraModule` for auth and alert emails.                                                                                                                                     |
| `EMAIL_FROM`        | String (default `'BuyWise <noreply@buywise.local>'`) | **Yes**                    | Sender address (`Name <email@domain>`). For Resend production, use a verified dedicated subdomain (e.g. `BuyWise <noreply@mail.yourdomain.com>`) with **SPF, DKIM, and DMARC** configured. Before domain verification, Resend allows `BuyWise <onboarding@resend.dev>` for testing to your own account email or Resend test addresses. |
| `RESEND_API_KEY`    | Optional string                              | **Yes** (if `EMAIL_PROVIDER=RESEND`) | **Resend** ([resend.com/api-keys](https://resend.com/api-keys)). Create a restricted `sending_access` API key for production runtime. In non-production, emails log to console when omitted.                                |
| `BREVO_API_KEY`     | Optional string                              | **Yes** (if `EMAIL_PROVIDER=BREVO`)  | **Brevo** ([app.brevo.com](https://app.brevo.com) → SMTP & API → API Keys). In non-production, emails log to console when omitted.                                                                                            |
| `PUSH_PROVIDER`     | `'VAPID'` (default `'VAPID'`) | No                        | Web Push adapter selector (Phase 3).                                                                                                                                                             |
| `VAPID_PUBLIC_KEY`  | Optional string               | No (Phase 3)              | Generate with `npx web-push generate-vapid-keys`.                                                                                                                                                |
| `VAPID_PRIVATE_KEY` | Optional string               | No (Phase 3)              | Generate with `npx web-push generate-vapid-keys`.                                                                                                                                                |
| `VAPID_SUBJECT`     | Optional string               | No (Phase 3)              | Contact `mailto:` or `https:` URI (e.g. `mailto:alerts@yourdomain.com`).                                                                                                                         |

### Observability (Optional)

| Variable             | Type / Default  | Prod Required | Description & Where to Obtain                                                       |
| :------------------- | :-------------- | :------------ | :---------------------------------------------------------------------------------- |
| `SENTRY_DSN`         | Optional string | Optional      | **Sentry** ([sentry.io](https://sentry.io) → Project Settings → Client Keys (DSN)). |
| `OBSERVE_APP_KEY`    | Optional string | Optional      | NestJS Observe app key (if enabled).                                                |
| `OBSERVE_APP_SECRET` | Optional string | Optional      | NestJS Observe app secret (if enabled).                                             |

---

## 2. Frontend (`apps/web`) Environment Variables

Validated by `serverEnvSchema` in [`apps/web/lib/env.ts`](../apps/web/lib/env.ts).

| Variable               | Type / Default                                                      | Prod Required | Description & Where to Obtain                                                                                                                         |
| :--------------------- | :------------------------------------------------------------------ | :------------ | :---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NODE_ENV`             | `'development' \| 'test' \| 'production'` (default `'development'`) | **Yes**       | Set automatically by Vercel / Node hosting in production.                                                                                             |
| `API_URL`              | Valid URL (default `'http://localhost:3001'`)                       | **Yes**       | Deployed `apps/api` base URL (e.g. `https://api-xyz.run.app`). Used by `api-server.ts` and `next.config.ts` same-origin rewrites (`/api/*`, `/v1/*`). |
| `NEXT_PUBLIC_SITE_URL` | Valid URL (default `'http://localhost:3000'`)                       | **Yes**       | Public web origin URL (e.g. `https://buywise.example.com`). Used for canonical URLs, share links, and `sitemap.xml`.                                  |
| `SENTRY_DSN`           | Optional string                                                     | Optional      | Sentry DSN for Next.js error tracking.                                                                                                                |

---

## 3. Production Deployment & Scheduler Checklist

1. **Pre-deploy verification:**
   ```bash
   pnpm build && pnpm typecheck && pnpm lint && pnpm test
   ```
2. **MongoDB Atlas (M0):**
   - Configure database user and network access for the `apps/api` host.
   - Keep `maxPoolSize: 5` (Atlas M0 connection/memory limits).
   - Better Auth creates its own indexes on boot; Mongoose creates application indexes.
3. **Deploy `apps/api` (e.g., Google Cloud Run):**
   - Set all required `apps/api` variables above.
   - Ensure request timeout allows SSE streaming on `POST /v1/research/:id/messages/stream`.
4. **Deploy `apps/web` (e.g., Vercel / Cloud Run):**
   - Set `API_URL` and `NEXT_PUBLIC_SITE_URL`.
   - Verify `/api/*`, `/v1/*`, and `/v1/out/:id` pass-through `302` rewrites preserve first-party cookies (`SameSite=Lax`).
5. **Configure Scheduled Jobs (e.g., Google Cloud Scheduler):**
   - `POST <API_URL>/internal/jobs/tick` every **10 minutes** with header `x-internal-secret: <INTERNAL_JOB_SECRET>` (reclaims expired jobs, reaps stale sessions, processes queued research/alert/refresh jobs).
   - `POST <API_URL>/internal/jobs/daily` **once daily** with header `x-internal-secret: <INTERNAL_JOB_SECRET>` (runs daily price rollup and enforces the 400 MB Atlas M0 storage ceiling).
