# Spec Delta

## ADDED Requirements

### Requirement: Research creation normalizes accidental leading slash commands

`ResearchService.createResearch` SHALL strip recognized leading `/command` prefixes (`/quick`, `/compare`, `/alternatives`, `/deep`, `/prices`, `/specs`, `/reviews`) from `rawInput` and map mode commands to the corresponding `ResearchMode` before calling `ai.parseQuery` or persisting the session.

#### Scenario: Accidental leading slash command in rawInput is normalized before parsing

- **WHEN** `POST /v1/research` receives `rawInput: "/alternatives Sony WH-1000XM5"`
- **THEN** the domain normalizer extracts `mode: "ALTERNATIVES"` and passes clean `rawInput: "Sony WH-1000XM5"` to `parseQuery` and session persistence
