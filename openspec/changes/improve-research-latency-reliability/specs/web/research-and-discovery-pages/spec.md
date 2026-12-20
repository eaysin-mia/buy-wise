# Spec Delta

## MODIFIED Requirements

### Requirement: Research history, live session workflow, and public shared report pages
`apps/web/app/` SHALL implement `/research` (cursor-paginated session history), `/research/[id]` (live `ResearchProgress`, skippable `NEEDS_CLARIFICATION` form, `ReportView`, share toggle, regenerate/cancel actions, and `ResearchChat`), and `/research/share/[token]` (public read-only `ReportView`).

#### Scenario: Live research session transitions from polling progress to report and chat
- **WHEN** a user opens `/research/[id]` for a `QUEUED` or `RUNNING` session
- **THEN** `ResearchProgress` polls promptly with an adaptive interval that backs off during prolonged work, refreshes promptly when the page becomes visible again, stops polling at a terminal status, and then renders `ReportView` and `ResearchChat` for completed sessions

## ADDED Requirements

### Requirement: Delayed research requests receive honest, recoverable feedback
The research UI SHALL show a dismissible delay toast when a submission or research-session/report load remains pending beyond two seconds, without claiming an unverified cause; it SHALL retain the existing stage progress and expose actionable errors if the request fails.

#### Scenario: Research submission has not yet been accepted
- **WHEN** submitting new research remains pending beyond two seconds
- **THEN** the UI displays a neutral message that research is starting and progress will appear after acceptance, without claiming that the server is waking from a cold start

#### Scenario: Existing research link is still loading
- **WHEN** loading a research session or report remains pending beyond two seconds
- **THEN** the UI displays a neutral loading-delay toast and keeps its loading state until data arrives or an error is shown

#### Scenario: Accepted research is progressing
- **WHEN** the API has accepted the request and the session is `QUEUED` or `RUNNING`
- **THEN** the UI uses the existing named-stage progress view instead of repeating the delayed-submission toast

#### Scenario: Research request fails
- **WHEN** a submission, session load, or report load fails
- **THEN** the UI dismisses the delay toast and presents an actionable error state without discarding the user's submitted research text
