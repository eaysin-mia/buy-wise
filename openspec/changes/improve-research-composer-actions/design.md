# Design

## Context

`ResearchComposer` (`apps/web/features/research/components/research-composer.tsx`) is shared across `/` (`HomeResearchHero`), `/research` (`ResearchHistoryClient`), and `/research/[id]` (`ResearchSessionClient`). Currently, `stripTriggerText("")` schedules `requestAnimationFrame(() => el.setSelectionRange(0, 0))` while `handleSelectSlash` synchronously prepends `"/command "` when `onSlashAction` is absent, resetting the caret to index `0`. Meanwhile, `HomeResearchHero` passes `onSlashAction` which immediately navigates away on selection, discarding user input.

## Goals / Non-Goals

**Goals:**

- Replace competing `requestAnimationFrame` caret updates with a single atomic `replaceTrigger` helper so caret placement works identically whether `/` is at index `0` or mid-sentence.
- Render selected actions as structured removable pills (`Badge`) with dynamic placeholder guidance and clean `Backspace` / `×` removal.
- Guard IME composition (`e.nativeEvent.isComposing`), preserve drafts on submit error, and eliminate popover clipping (`max-h-72`).
- Keep `rawInput` clean human text on `POST /v1/research` while forwarding `ResearchMode` (`QUICK`, `COMPARE`, `ALTERNATIVES`, `DEEP`).

**Non-Goals:**

- Modifying `CreateResearchMessageSchema`, `AiService.answerFollowUp`, or SSE streaming contracts (avoid unnecessary churn; follow-up chat formats active focus pills cleanly on the client).
- Converting `ResearchComposer` to `contentEditable`.

## Decisions

1. **Structured `selectedAction` pill state + atomic `replaceTrigger` helper**
   - _Rationale:_ Matches ChatGPT/Perplexity/Linear patterns. Keeps `rawInput` clean, prevents `rAF` caret races, and provides immediate inline guidance via dynamic placeholders.

2. **Context-aware action list (7 clean actions, no `/url` or `/refresh` clutter)**
   - **New research (`/`, `/research`):** `/quick` (`QUICK`), `/compare` (`COMPARE`), `/alternatives` (`ALTERNATIVES`), `/deep` (`DEEP`), plus prompt focus pills `/prices`, `/specs`, `/reviews`.
   - **Follow-up chat (`/research/[id]`):** `/prices`, `/specs`, `/reviews`, `/alternatives`, `/compare` (formats a clean focused follow-up question on submit).
   - _Rationale:_ URLs are already auto-detected by `detectQueryInputType`, and `/refresh` had no implementation on `/research` or `/research/[id]`.

3. **Defensive backend normalization in `research.rules.ts`**
   - _Rationale:_ Pure `normalizeLeadingSlashCommand(rawInput, mode)` handles any manually typed `/command` submitted without selecting from the menu, ensuring `researchSession.rawInput` and `ai.parseQuery` never receive raw slash prefixes.

## Risks / Trade-offs

- **Backwards-compatible `ResearchComposer` props:** `mode` and `actionFocus` on `onSubmit` are optional so existing tests/callers remain compatible while `HomeResearchHero`, `ResearchHistoryClient`, and `ResearchSessionClient` opt in cleanly.
