# Spec Delta

## ADDED Requirements

### Requirement: Render DEPENDS verdict, monetization badges, stated freshness, and new notice codes
`VerdictBanner` SHALL render `DEPENDS` with its `condition` claim. `NoticeBar` SHALL render `VARIANT_UNCLEAR`, `SOURCE_PARTIAL`, `OUT_OF_SCOPE`, `CANNOT_PREDICT`, and `CANNOT_VERIFY`. `EvidenceChip` and `SourceList` SHALL display `monetization` badges (`Affiliate list` / `Sponsored`) when applicable. `FreshnessStamp` SHALL display `statedUpdatedAt` age when available alongside `capturedAtKnown === false` (`unknown`) handling.

#### Scenario: DEPENDS verdict displays the deciding condition
- **WHEN** a report has `verdict: "DEPENDS"` and a `condition` claim
- **THEN** `VerdictBanner` displays the condition headline prominently without declaring a universal winner

### Requirement: Clean v2 blocks-only ReportView without legacy sections fallback
`ReportView` and report copy actions SHALL render solely from `report.blocks` (`schemaVersion: 2`), removing legacy `report.sections` rendering and `% off` discount badges.

#### Scenario: ReportView renders typed blocks cleanly
- **WHEN** a `ResearchReportDto` is rendered in `/research/[id]` or `/research/share/[token]`
- **THEN** `ReportView` renders `blocks` (`notice`, `verdict`, `summary`, `price`, `sellers`, `specs`, `conflict`, `issues`, `alternatives`, `fit`, `needs_check`, `followups`) directly
