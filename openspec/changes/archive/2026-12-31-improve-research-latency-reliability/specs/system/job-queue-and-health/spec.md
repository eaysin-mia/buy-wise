# Spec Delta

## ADDED Requirements

### Requirement: Serverless background jobs have bounded runtime execution
The system SHALL keep accepted background work registered with the active runtime until completion or a safe execution deadline, and SHALL persist a truthful job outcome before the invocation can terminate.

#### Scenario: Background work continues after an accepted response
- **WHEN** an API request returns while its accepted job is still running
- **THEN** the runtime continues tracking the job within its execution limit and the durable job record remains the source of truth

#### Scenario: Job reaches its execution deadline
- **WHEN** a background job cannot safely finish within the remaining invocation budget
- **THEN** the system persists a retryable or terminal failure outcome and does not mark the job complete

### Requirement: Persisted jobs are recovered only by an invoked worker
The system SHALL process due and expired jobs only when a fast path or explicit worker tick is invoked; storing a job in MongoDB alone SHALL NOT be represented as autonomous execution or recovery.

#### Scenario: Retryable job is waiting without a worker invocation
- **WHEN** a retryable job becomes due and no worker or tick invocation occurs
- **THEN** the job remains durably queued and is not reported as automatically retried

#### Scenario: Explicit tick reclaims an expired lease
- **WHEN** `/internal/jobs/tick` is invoked after a job lease expires
- **THEN** the tick can reclaim the job according to its persisted attempt count and existing backoff rules
