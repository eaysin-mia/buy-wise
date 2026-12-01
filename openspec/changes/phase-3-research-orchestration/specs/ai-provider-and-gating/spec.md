# Spec Delta

## ADDED Requirements

### Requirement: Prompt templates align strictly with Zod output contracts
All AI prompt instructions (`query-parser`, `review-analyzer`, `alternative-engine`, `research-synthesizer`, `follow-up`) SHALL specify exact field names and enum literals (`ClaimSupport`: `SUPPORTED | PARTIAL | UNVERIFIED`, `ReportSectionKey`) matching their `@buywise/dtos/ai` Zod validation schemas.

#### Scenario: Query parser, synthesizer, and follow-up prompts match schema keys
- **WHEN** an LLM responds following `QUERY_PARSER_SYSTEM_PROMPT`, `RESEARCH_SYNTHESIZER_SYSTEM_PROMPT`, or `FOLLOW_UP_SYSTEM_PROMPT`
- **THEN** the output validates cleanly against `QueryIntentSchema`, `ResearchSynthesizerOutputSchema`, and `FollowUpOutputSchema` without field-name or enum mismatches

### Requirement: Clarification questions generated for ambiguous natural-language queries
The AI and research domain SHALL detect ambiguous `NATURAL_LANGUAGE` queries lacking category/product specificity and key constraints (such as budget or primary use case) and emit 1–3 skippable clarification questions bounded by `ClarificationQuestionSchema`.

#### Scenario: Underspecified natural-language input yields up to 3 clarification options
- **WHEN** a `NATURAL_LANGUAGE` query omits budget and primary usage/constraints and has no attached product IDs
- **THEN** ambiguity evaluation returns `1` to `3` skippable `ClarificationQuestionDto` items instead of guessing unstated constraints
