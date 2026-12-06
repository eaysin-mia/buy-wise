# Tasks

## 1. Backend Slash-Command Normalization

- [x] 1.1 Add pure `normalizeLeadingSlashCommand` helper in `apps/api/src/modules/research/domain/research.rules.ts`, call it at the start of `ResearchService.createResearch` in `apps/api/src/modules/research/application/research.service.ts`, and add unit tests in `apps/api/src/modules/research/__tests__/research.rules.spec.ts`; run `pnpm --filter api test`.

## 2. Frontend `ResearchComposer` Action Pills & Edge-Case Fixes

- [x] 2.1 Refactor `ResearchComposer` (`apps/web/features/research/components/research-composer.tsx`) to:
  - Replace inline `/command ` text insertion and `stripTriggerText` race with an atomic `replaceTrigger` helper and `selectedAction` pill state (`Badge` with `×` and `Backspace` removal only when empty and caret at `0`)
  - Add per-action descriptions, dynamic placeholder hints, `max-h-72` on `CommandList`, `isComposing` guard on `Enter`, `COMPARE` empty-text submit with 2–3 `@mentions`, and context-aware action filtering (`new-research` vs `follow-up`).
- [x] 2.2 Update `HomeResearchHero`, `ResearchHistoryClient`, and `ResearchSessionClient` to forward `mode` / `actionFocus` from `ResearchComposer.onSubmit` cleanly without discarding user text.
- [x] 2.3 Add unit tests in `apps/web/features/research/__tests__/research-components.test.tsx` covering action metadata, context filtering, and `detectQueryInputType`; run `pnpm --filter web test`.

## 3. Verification

- [x] 3.1 Run `pnpm typecheck`, `pnpm lint`, and `pnpm test` across the workspace to confirm zero regressions.
