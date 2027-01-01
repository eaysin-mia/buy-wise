# Tasks

## 1. API Google provider and configuration

- [x] 1.1 Add Google OAuth client ID and secret to validated API configuration, enforce complete credentials outside tests, and cover missing, partial, and complete values; verify with `pnpm --filter api exec vitest run src/infra/__tests__/env.spec.ts src/infra/email/__tests__/email-adapters.spec.ts`.
- [x] 1.2 Configure Google's standard identity provider in the existing Better Auth instance and add focused tests for provider registration without live network calls; verify with `pnpm --filter api exec vitest run src/infra/auth/__tests__/auth.instance.spec.ts`.
- [x] 1.3 Update `.env.example`, `docs/ENV_REFERENCE.md`, `docs/API_SPEC.md`, `docs/ARCHITECTURE.md`, and `README.md` with server-only credential names, exact callback requirements, registered-preview-origin limits, and manual OAuth smoke-test steps; verify the docs contain no credential values and `git diff --check` passes.

## 2. Existing web auth UI

- [x] 2.1 Expose Google through the existing Better Auth UI provider configuration and add focused tests for sign-in, sign-up, cancellation/failure handling, and preservation of existing auth flows; verify with `pnpm --filter web exec vitest run components/__tests__/providers.test.tsx` and `pnpm --filter web exec playwright test e2e/google-auth.spec.ts`.

## 3. Integration verification

- [x] 3.1 Run `pnpm lint`, `pnpm typecheck`, `pnpm test`, and `pnpm build`; verify all pass without adding a live Google-provider dependency to automated tests.
