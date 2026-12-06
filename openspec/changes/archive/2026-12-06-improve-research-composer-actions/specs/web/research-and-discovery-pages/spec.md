# Spec Delta

## ADDED Requirements

### Requirement: ResearchComposer renders slash actions as removable pills with deterministic cursor placement

`ResearchComposer` SHALL strip the `/trigger` fragment atomically when a slash action is selected, render the selected action as a removable pill (`Badge`) with a clear description and dynamic textarea placeholder hint, guard `Enter` during IME composition, and keep the caret positioned at the exact edit offset (never jumping to index `0`).

#### Scenario: Selecting a slash action preserves caret position after remaining text

- **WHEN** a user types `/alternatives` (or `/quick`) in `ResearchComposer` and selects the action via `Enter`, `Tab`, or mouse click
- **THEN** the `/alternatives` trigger is removed, an `Alternatives` action pill is shown with a prompt hint placeholder, and the textarea caret stays at the insertion point so subsequent typing appends cleanly

#### Scenario: Submitting with an active action pill sends structured mode without raw slash text

- **WHEN** a user selects `/alternatives`, types `"Sony WH-1000XM5"`, and submits on `/` or `/research`
- **THEN** `onSubmit` receives `rawInput: "Sony WH-1000XM5"` and `mode: "ALTERNATIVES"` (not `"/alternatives Sony WH-1000XM5"`)

#### Scenario: Compare action with attached mentions and empty text opens comparison view

- **WHEN** a user has 2–3 `@mention` variants attached, activates `/compare`, and submits with empty textarea text on `/` or `/research`
- **THEN** the composer routes directly to `/compare?variantIds=...` without requiring extra prompt text
