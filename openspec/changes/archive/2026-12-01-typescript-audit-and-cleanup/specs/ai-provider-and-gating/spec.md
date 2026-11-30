# Spec Delta: ai-provider-and-gating

## Purpose

Standardizes the LLM provider contract, deduplicates structured JSON response parsing and evidence filtering, and ensures verified database numbers can be injected into all synthesized reports and follow-up answers.

## ADDED Requirements

### Requirement: LlmProvider contract includes configuration check and consistent embed signature
Every LLM provider implementing `LlmProvider` SHALL expose `isConfigured(): boolean` and accept `texts: string[]` in `embed(texts: string[]): Promise<number[][]>`.

#### Scenario: Router checks provider readiness through the interface
- **WHEN** `LlmRouterService` evaluates primary or fallback availability
- **THEN** both providers satisfy `LlmProvider` including `isConfigured()` and `embed(texts)`

### Requirement: LLM providers share a single JSON parsing and Zod validation pipeline
All LLM providers SHALL validate raw text responses through a shared JSON parsing and Zod schema validation helper that throws `AiOutputInvalidError` on empty, malformed JSON, or schema-invalid outputs.

#### Scenario: Malformed JSON or schema mismatch triggers AiOutputInvalidError
- **WHEN** either Gemini or OpenAI-compatible fallback returns empty text, invalid JSON, or JSON failing the target Zod schema
- **THEN** the shared validation helper throws `AiOutputInvalidError` with provider context

### Requirement: AiDomain forwards verified database numbers to EvidenceGateService
`AiDomain.synthesizeReport()` and `AiDomain.answerFollowUp()` SHALL accept optional `verifiedNumbers` records and pass them to `EvidenceGateService` so numeric placeholders are deterministically populated from verified database values.

#### Scenario: Verified numbers are injected during report synthesis and follow-up
- **WHEN** `AiDomain.synthesizeReport` or `AiDomain.answerFollowUp` is called with `verifiedNumbers`
- **THEN** `EvidenceGateService` injects matching `{{key}}` placeholders and scrubs unresolved placeholders
