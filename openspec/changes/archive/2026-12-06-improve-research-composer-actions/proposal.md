# Proposal

## Why

The `ResearchComposer` slash-action flow currently has cursor, state, and end-to-end integration bugs observed on `/`, `/research`, and `/research/[id]`:

1. **Cursor jumps before the action text:** `handleSelectSlash` calls `stripTriggerText("")` (which schedules `requestAnimationFrame(() => el.setSelectionRange(0, 0))`) and then synchronously prepends `"/alternatives "` via `setText()`, causing the browser to reset the caret to index `0` on the next frame.
2. **Inconsistent behavior across pages & polluted `rawInput`:** On `/`, `onSlashAction` navigates away immediately and discards typed text; on `/research` and `/research/[id]`, `onSlashAction` is omitted so raw `"/alternatives z"` text is submitted to `POST /v1/research`, polluting session titles and `ai.parseQuery`.
3. **Popover clipping & unhandled edge cases:** `CommandList` (`max-h-60`) clips the bottom item, `DEEP` mode is not exposed, IME composition (`isComposing`) is not guarded on `Enter`, and `/refresh` / `/url` add clutter without working reliably across contexts.

## What Changes

- **Replace raw `/command` text insertion with structured Action Pills in `ResearchComposer`:**
  - Selecting a slash action (via `/` menu or `+` menu) strips only the `/trigger` fragment via one atomic `replaceTrigger` update, sets a structured `selectedAction` state rendered as a removable pill (`Badge`) alongside `@mentions`, updates the textarea placeholder with a clear prompt hint for that action, and keeps the caret at the exact target offset.
  - Handle keyboard and input edge cases: `Backspace` removes the active pill only when `selectionStart === 0 && selectionEnd === 0` and text is empty; `Enter` ignores `e.nativeEvent.isComposing`; submit errors preserve `text`, `mentions`, and `selectedAction`.
  - Use `max-h-72` on `CommandList`, drop redundant `/url` and broken `/refresh` items, and filter actions by context (`new-research`: `/quick`, `/compare`, `/alternatives`, `/deep`, `/prices`, `/specs`, `/reviews`; `follow-up`: `/prices`, `/specs`, `/reviews`, `/alternatives`, `/compare`).
- **Unify submission without unnecessary DTO/SSE churn:**
  - `CreateResearchSchema` already carries `mode: ResearchModeSchema` (`QUICK | COMPARE | ALTERNATIVES | DEEP | PRODUCT | REQUIREMENTS`); new-research callers forward `mode` with clean `rawInput`, and `COMPARE` with 2–3 `@mentions` and empty text opens `/compare?variantIds=...`.
  - Follow-up chat (`ResearchSessionClient`) formats any active focus pill into the follow-up question cleanly without altering `CreateResearchMessageSchema` or SSE endpoints.
- **Defensive backend slash normalization (`apps/api/src/modules/research`):**
  - Add pure `normalizeLeadingSlashCommand` in `research.rules.ts` and call it in `ResearchService.createResearch` so any manually typed leading `/command` is stripped from `rawInput` and mapped to the corresponding `ResearchMode`.

## Capabilities

### New Capabilities

- None.

### Modified Capabilities

- `web/research-and-discovery-pages`: Upgrade `ResearchComposer` slash actions to structured removable Action Pills with atomic caret placement, dynamic prompt hints, IME/Backspace/error edge-case handling, and unified mode/focus submission across `/`, `/research`, and `/research/[id]`.
- `research/session-and-orchestration`: Normalize accidental leading `/command` prefixes in `ResearchService.createResearch` via pure domain rules before query parsing and session persistence.

## Impact

- `apps/api/src/modules/research/domain/research.rules.ts`, `apps/api/src/modules/research/application/research.service.ts`, `apps/api/src/modules/research/__tests__/research.rules.spec.ts`
- `apps/web/features/research/components/research-composer.tsx`
- `apps/web/features/research/components/home-research-hero.tsx`, `research-history-client.tsx`, `research-session-client.tsx`
- `apps/web/features/research/__tests__/research-components.test.tsx`
