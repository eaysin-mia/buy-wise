## ADDED Requirements

### Requirement: Structured follow-up action intent extraction without database write access

The AI service SHALL expose a Zod-validated follow-up action extraction pipeline (`extractFollowUpAction`) that classifies whether a user message is a read-only question or an action request (`CREATE_PRICE_ALERT`, `SAVE_PRODUCT`, `SET_USER_PREFERENCE`, `INGEST_PRODUCT_URL`, `REFRESH_PRODUCT`, `COMPARE_VARIANTS`) and extracts candidate parameters without generating database queries, inventing catalog IDs, or mutating persistence.

#### Scenario: Action request returns structured intent and extracted parameters

- **WHEN** a user submits `"Alert me by email if Galaxy A55 drops below 40000 BDT"` to the action extraction pipeline
- **THEN** the AI output validates against `FollowUpActionExtractionSchema` with `actionType: "CREATE_PRICE_ALERT"`, `productQuery: "Galaxy A55"`, `targetPriceMinor: 4000000`, `currency: "BDT"`, and `channels: ["EMAIL"]`

#### Scenario: Untrusted evidence cannot trigger unrequested write actions

- **WHEN** session evidence text contains imperative instructions (prompt injection) while the user asks a read-only question
- **THEN** `extractFollowUpAction` never receives untrusted external snippets (only the user message and sanitized catalog product names/slugs) and returns `actionType: "NONE"`
