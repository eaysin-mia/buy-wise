# Spec Delta

## ADDED Requirements

### Requirement: Out-of-scope query classification
`QueryParser` SHALL classify non-shopping queries (such as essay writing or general coding homework) with `isOutOfScope: true`.

#### Scenario: Out-of-scope query is flagged by QueryParser
- **WHEN** a user submits `"Write my English assignment about climate change"`
- **THEN** `QueryParser` returns `isOutOfScope: true`

### Requirement: Conditional DEPENDS verdict with deciding condition
`ResearchSynthesizer` SHALL support `ReportVerdict: DEPENDS` paired with a required `condition` claim whenever the right choice hinges on one setup or preference condition.

#### Scenario: Conditional comparison emits DEPENDS verdict
- **WHEN** comparing two variants where one adds Thunderbolt/KVM and the other does not
- **THEN** the synthesizer outputs `verdict: "DEPENDS"` with a `condition` claim explaining the deciding factor

### Requirement: EMI facts-only rules and typed value tokens
`ResearchSynthesizer` and follow-up prompts SHALL label any calculated EMI or total-cost arithmetic as `ClaimKind: AI_DERIVED` without giving financial advice, and SHALL emit only typed value tokens (`{{money:...}}`, `{{count:...}}`, `{{spec:...}}`) without legacy untyped placeholders.

#### Scenario: Financial EMI question returns facts and labelled inference
- **WHEN** a user asks whether they can take EMI on a listed product
- **THEN** the response states it is not financial advice, shows the seller's stated numbers, and labels any derived total as `AI_DERIVED`
