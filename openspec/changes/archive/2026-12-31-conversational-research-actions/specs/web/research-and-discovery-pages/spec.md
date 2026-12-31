## ADDED Requirements

### Requirement: Interactive conversational action and preference cards in ResearchChat

`ResearchChat` SHALL render a `ResearchActionCard` below any assistant message carrying an `actionProposal`, displaying an inline `@workspace/ui/components/questionnaire` slot/preference prompt for `NEEDS_INPUT`, an editable human-in-the-loop confirmation card (with `GuestUpgradePrompt` for guests on account-only actions) for `READY_TO_CONFIRM`, and a receipt badge with deep links for `EXECUTED` or `CANCELLED`.

#### Scenario: NEEDS_INPUT proposal renders inline slot and preference questionnaire

- **WHEN** an assistant message arrives with `actionProposal.status === "NEEDS_INPUT"`
- **THEN** `ResearchActionCard` renders the clarification questions and quick-pick options, and submitting answers posts a follow-up turn to resolve the pending action

#### Scenario: READY_TO_CONFIRM proposal requires explicit user confirmation before execution

- **WHEN** an assistant message arrives with `actionProposal.status === "READY_TO_CONFIRM"` for a signed-in registered user
- **THEN** `ResearchActionCard` displays the preference changes (if any) and action parameters with **Confirm & Run** and **Cancel** buttons, calling `POST /v1/research/:id/actions/confirm` or `/cancel` only on click

#### Scenario: Anonymous guest sees GuestUpgradePrompt for account-only READY_TO_CONFIRM actions

- **WHEN** an anonymous guest views a `READY_TO_CONFIRM` card where `requiresAccount === true`
- **THEN** `ResearchActionCard` displays `GuestUpgradePrompt` linking to sign-in/sign-up with `redirectTo` back to `/research/[id]` instead of calling the confirm endpoint
