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
| `PORT`        | Positive integer (default `3001`)                                   | No            | HTTP listen port. Vercel injects `PORT` for the NestJS function.                                                                                                                     |
| `MONGODB_URI` | String (default `'mongodb://localhost:27017/buywise'`)              | **Yes**       | **MongoDB Atlas** ([cloud.mongodb.com](https://cloud.mongodb.com)) M0 3-node replica set URI (`mongodb+srv://...`). Replica set is required for Better Auth and `withTransaction()`. |

### Authentication & CORS (Better Auth)

| Variable             | Type / Default                                | Prod Required | Description & Where to Obtain                                                                                                                               |
| :------------------- | :-------------------------------------------- | :------------ | :---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `BETTER_AUTH_SECRET` | String, **min 32 chars in production**        | **Yes**       | Signs Better Auth sessions/tokens. Generate locally with `openssl rand -base64 32`.                                                                         |
| `BETTER_AUTH_URL`    | Valid URL (default `'http://localhost:3000'`) | **Yes**       | Public web origin used for cookies and email verification/reset links. On Vercel, defaults to the deployment host; set explicitly if using a custom domain. |
| `WEB_ORIGIN`         | String (default `'http://localhost:3000'`)    | **Yes**       | Allowed CORS origin and Better Auth `trustedOrigins`. On Vercel, defaults to the deployment host; set explicitly if using a custom domain.                  |
| `GOOGLE_CLIENT_ID`     | Non-empty string (optional in tests)         | **Yes (non-test)** | Google OAuth web client ID. Configure only in the API environment, paired with `GOOGLE_CLIENT_SECRET`.                                                   |
| `GOOGLE_CLIENT_SECRET` | Non-empty string (optional in tests)         | **Yes (non-test)** | Google OAuth web client secret. Keep it server-side; do not add it to web or `NEXT_PUBLIC_*` environment variables.                                         |

Google OAuth is enabled for every non-test API runtime and requires both
credentials. In Google Cloud Console, register the exact Better Auth callback
URI for each environment:

- Local: `http://localhost:3000/api/auth/callback/google`
- Production: `https://<your-domain>/api/auth/callback/google`
- Preview: use a stable preview origin registered with Google and open that
  same origin in the browser. Arbitrary per-deployment preview URLs are not
  supported because Google requires exact redirect URI matches.

For a manual smoke test, configure the API credentials and callback URI, open
`/auth/sign-in`, select Google, complete the provider flow, and verify return to
the configured destination with an authenticated session. Also verify cancel
or provider-error handling. Automated tests do not use live Google credentials
or make Google network requests.

### Internal Scheduler Jobs

| Variable              | Type / Default                            | Prod Required | Description & Where to Obtain                                                                                          |
| :-------------------- | :---------------------------------------- | :------------ | :--------------------------------------------------------------------------------------------------------------------- |
| `INTERNAL_JOB_SECRET` | Optional; min 32 characters in production | **Yes**       | Protects API `POST /internal/jobs/tick` and `POST /internal/jobs/daily`; generate locally with `openssl rand -hex 32`. |
| `CRON_SECRET`         | Optional; min 32 characters in production | **Yes**       | Vercel path schedule credential. Set it to the same value as `INTERNAL_JOB_SECRET`; do not log or expose this value. |

The API's internal guard reads `INTERNAL_JOB_SECRET` and accepts either
`x-internal-secret` or a matching Bearer credential. `CRON_SECRET` is the
deployment schedule credential naming convention in this repository template;
configure it only with a matching value where required by Vercel schedule
delivery. Do not include either secret in logs or documentation examples.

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

| Variable            | Type / Default                                       | Prod Required                        | Description & Where to Obtain                                                                                                                                                                                                                                                                                                          |
| :------------------ | :--------------------------------------------------- | :----------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `EMAIL_PROVIDER`    | `'RESEND' \| 'BREVO'` (default `'RESEND'`)           | **Yes**                              | Selects the active `EmailPort` implementation in `InfraModule` for auth and alert emails.                                                                                                                                                                                                                                              |
| `EMAIL_FROM`        | String (default `'BuyWise <noreply@buywise.local>'`) | **Yes**                              | Sender address (`Name <email@domain>`). For Resend production, use a verified dedicated subdomain (e.g. `BuyWise <noreply@mail.yourdomain.com>`) with **SPF, DKIM, and DMARC** configured. Before domain verification, Resend allows `BuyWise <onboarding@resend.dev>` for testing to your own account email or Resend test addresses. |
| `RESEND_API_KEY`    | Optional string                                      | **Yes** (if `EMAIL_PROVIDER=RESEND`) | **Resend** ([resend.com/api-keys](https://resend.com/api-keys)). Create a restricted `sending_access` API key for production runtime. In non-production, emails log to console when omitted.                                                                                                                                           |
| `BREVO_API_KEY`     | Optional string                                      | **Yes** (if `EMAIL_PROVIDER=BREVO`)  | **Brevo** ([app.brevo.com](https://app.brevo.com) → SMTP & API → API Keys). In non-production, emails log to console when omitted.                                                                                                                                                                                                     |
| `PUSH_PROVIDER`     | `'VAPID'` (default `'VAPID'`)                        | No                                   | Web Push adapter selector (Phase 3).                                                                                                                                                                                                                                                                                                   |
| `VAPID_PUBLIC_KEY`  | Optional string                                      | No (Phase 3)                         | Generate with `npx web-push generate-vapid-keys`.                                                                                                                                                                                                                                                                                      |
| `VAPID_PRIVATE_KEY` | Optional string                                      | No (Phase 3)                         | Generate with `npx web-push generate-vapid-keys`.                                                                                                                                                                                                                                                                                      |
| `VAPID_SUBJECT`     | Optional string                                      | No (Phase 3)                         | Contact `mailto:` or `https:` URI (e.g. `mailto:alerts@yourdomain.com`).                                                                                                                                                                                                                                                               |

### Observability (Optional)

| Variable             | Type / Default  | Prod Required | Description & Where to Obtain                                                       |
| :------------------- | :-------------- | :------------ | :---------------------------------------------------------------------------------- |
| `SENTRY_DSN`         | Optional string | Optional      | **Sentry** ([sentry.io](https://sentry.io) → Project Settings → Client Keys (DSN)). |
| `OBSERVE_APP_KEY`    | Optional string | Optional      | NestJS Observe app key (if enabled).                                                |
| `OBSERVE_APP_SECRET` | Optional string | Optional      | NestJS Observe app secret (if enabled).                                             |

---

## 2. Frontend (`apps/web`) Environment Variables

Validated by `serverEnvSchema` in [`apps/web/lib/env.ts`](../apps/web/lib/env.ts).

| Variable               | Type / Default                                                      | Prod Required | Description & Where to Obtain                                                                                                                                                                        |
| :--------------------- | :------------------------------------------------------------------ | :------------ | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NODE_ENV`             | `'development' \| 'test' \| 'production'` (default `'development'`) | **Yes**       | Set automatically by Vercel / Node hosting in production.                                                                                                                                            |
| `API_URL`              | Vercel service binding; local default `http://localhost:3001`       | **Yes**       | Vercel injects the API service base URL into web server functions through the `web → api` binding. Do not create this variable manually in Vercel. Local development uses the value in `.env.local`. |
| `NEXT_PUBLIC_SITE_URL` | Valid URL; Vercel host fallback                                     | **Yes**       | Public site origin used for canonical URLs, share links, and `sitemap.xml`. Vercel system environment variables supply the deployment host if this is unset; set explicitly for a custom domain.     |
| `SENTRY_DSN`           | Optional string                                                     | Optional      | Sentry DSN for Next.js error tracking.                                                                                                                                                               |

---

## 3. AI Evaluation Opt-in Variable

| Variable | Type / Default | Required | Description |
| :------- | :------------- | :------- | :---------- |
| `EVAL_LIVE_PROVIDER` | `'1'` enables the live smoke test | No | Opt-in shell/test variable used only by `pnpm --filter api eval:ai:live`. Normal `eval:ai` never enables live providers. |

`EVAL_LIVE_PROVIDER` is not a production runtime API setting. It is a local
evaluation gate and must not be enabled in normal CI or with production user
data.

---

## 4. Vercel Services Deployment & Scheduler Checklist

1. **Configure the Vercel project:**
   - Use the repository root (`./`) as the project root so Vercel reads `vercel.json`.
   - `vercel.json` defines the `api` NestJS and `web` Next.js services. Public routing sends `/v1/*` and `/api/*` to the API, `/internal/*` to the API for the internal-job guard, and other paths to the web service.
   - The web service calls the API using the `API_URL` service binding at runtime. Do not set `API_URL` as a Vercel environment variable or use it from build-time config.
   - Use Node.js `24.x` in the root package and Vercel project settings so builds and functions use the same major version.
   - Enable Vercel system environment variables. Production and preview hostnames are used to configure Better Auth and site metadata unless explicit URLs are set.
   - Vercel Services is currently Beta and available on all plans.
   - Turborepo may warn that Vercel project variables are not declared in `turbo.json`. Keep build-time inputs explicit; do not pass runtime-only API credentials or service bindings into build tasks just to suppress this warning. Next.js `NEXT_PUBLIC_*` inputs are covered by Turbo framework inference.
2. **Configure secrets directly in Vercel; never commit them:**
   - API service: `MONGODB_URI`, `BETTER_AUTH_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `INTERNAL_JOB_SECRET`, `CRON_SECRET`, and credentials required by the selected LLM/search/email providers.
   - Set `CRON_SECRET` and `INTERNAL_JOB_SECRET` to the same value.
   - Web service: the `API_URL` binding is injected automatically; no scheduler secret is required.
   - Vercel Hobby function usage is capped by included monthly limits. Current documentation lists 1,000,000 function invocations, 4 CPU-hours, 360 GB-hours of provisioned memory, and 10 GB of Fast Origin Transfer. Usage over Hobby limits can pause functionality until the applicable reset; it is not billed as Pro on-demand usage.
   - Vercel Services includes the first 1,000,000 service-binding requests on Hobby. Function and transfer usage still count against the plan's included limits.
3. **MongoDB Atlas (M0):**
   - Configure the database user and network access so the Vercel API can connect.
   - Keep `maxPoolSize: 5` (Atlas M0 connection/memory limits).
   - Better Auth creates its own indexes on boot; Mongoose creates application indexes.
4. **Scheduler status:**
   - `vercel.json` defines `buywise-tick` every 15 minutes and `buywise-daily` once daily at 03:00 UTC.
   - Both schedules target their existing `POST /internal/jobs/*` API routes and require valid internal authentication.
   - **Local:** run `vercel dev`, then in another terminal invoke `vercel schedules invoke buywise-tick --local` or `vercel schedules invoke buywise-daily --local`. Vercel Services schedules may require manual route verification if local service schedule support reports `DEV_SCHEDULE_SERVICE_FUNCTION_UNSUPPORTED`.
   - **Preview:** static schedules are inactive in Preview by default. Enable only the needed schedule for safe testing with `vercel schedules enable <name> --git-branch <branch> --for 2h`.
   - **Production:** static schedules become active when the deployment becomes production. Monitor them in the Vercel dashboard under Observability → Schedules.
   - **Manual one-time:** use `vercel schedules invoke buywise-tick` or `vercel schedules invoke buywise-daily` for the production schedule. Direct API testing requires `x-internal-secret` or a matching Bearer credential.
   - **Pause/rerun:** disable or enable a schedule by name in the dashboard or CLI. Renaming is not an operational pause; it creates a new schedule and resets its state/history.
   - **Retry:** schedule targets do not add schedule-level retries. MongoDB queue jobs retain their existing exponential-backoff and dead-letter lease behavior.
   - **Monitoring:** inspect execution history, duration, outcome, and structured API logs. Logs include only privacy-safe counts, timing, outcome, and request ID; never include credentials or raw work/provider content.
5. **Pre-deploy verification:**

   ```bash

   pnpm build && pnpm typecheck && pnpm lint && pnpm test
   ```
