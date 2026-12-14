---
feature: "Executable Evidence"
feature_path: docs/features/executable-evidence
feature_issue: "#1212"
epic: "Criterion evidence through guarantees"
slug: criterion-evidence-through-guarantees
created: 2026-12-13
type: enhancement
complexity: M
complexity_drivers: [three stories across the decision-record stage and analyze, two M stories, both analyze stories read the citations the first story adds]
concepts: ["decision-record", "initiative", "issue-sourced-planning", "epic-approval-gate", "publishing-config-resolution", "issue-kind-classification", "initiative-context"]
link: "#1096"
record: "#1229"
record_state: closed
---

# Epic: Criterion evidence through guarantees

## Description

Analyze marks each decision-record guarantee `tested`, `judged` or `failing`, depending on the tests named after it. Acceptance criteria get no such mark. A lead who reads a verdict can see that guarantee G3 is tested, but not which criterion that supports. A criterion that no guarantee covers looks the same as one that several tested guarantees cover.

This epic connects the two. Each guarantee in a decision record cites the criteria it serves, by the stable IDs that #1095 added, such as `1169:AC2`. Analyze then derives each criterion's evidence from the guarantees that cite it, and lists every criterion that no guarantee cites as a coverage gap.

This is the second and last epic under initiative #1094. When it ships, a verdict shows which criteria rest on tested guarantees and which no guarantee covers.

## Success Metrics

- In a decision record filed after this change, for an epic whose criteria carry IDs, every guarantee either cites at least one criterion or states that it serves none.
- In an analyze verdict against such a record, every criterion the verdict covers that carries an ID shows either an evidence mark or a coverage gap.
- An epic whose decision record was filed before this change is analyzed with the same result it had before the change.

## Personas

Per `docs/product/context.md`.

## Smallest Usable Version

Guarantees cite the criteria they serve; Analyze derives criterion evidence from guarantees; Analyze flags a criterion no guarantee cites

## User Stories

### Story #1203: Guarantees cite the criteria they serve

- **story_type:** user
- **size:** M

**As a** lead approving a decision record, **I want** each guarantee to cite the acceptance criteria it serves, **so that** I can see what each guarantee is for and later stages can trace a criterion to its guarantees.

#### Acceptance Criteria

- [ ] AC1: **Given** an epic whose criteria carry IDs, **when** its decision record is drafted, **then** each guarantee that serves a criterion cites it by ID with the story's issue number in front, such as `1169:AC2`
- [ ] AC2: **Given** a guarantee that serves no criterion, such as one that preserves existing behaviour, **when** the record is drafted, **then** the guarantee states that it serves none and the record can still be filed
- [ ] AC3: **Given** an epic whose criteria carry IDs, and a guarantee that cites an ID naming no live criterion of the epic, or that neither cites a criterion nor states that it serves none, **when** the record is about to be filed, **then** filing stops and the message names the guarantee and what is wrong
- [ ] AC4: **Given** an epic whose criteria carry no IDs, **when** its decision record is drafted and filed, **then** no guarantee needs a criterion citation and filing works as before

### Story #1204: Analyze derives criterion evidence from guarantees

- **story_type:** user
- **size:** M

**As a** lead reading an analyze verdict, **I want** each criterion to show the evidence of the guarantees that cite it, **so that** I can see which criteria rest on tests Nexus ran and which rest only on model judgment.

#### Acceptance Criteria

- [ ] AC1: **Given** a criterion whose citing guarantees are all marked `tested`, **when** analyze reports, **then** the verdict marks the criterion `tested` and names those guarantees
- [ ] AC2: **Given** a criterion with at least one citing guarantee marked `judged` and none marked `failing`, **when** analyze reports, **then** the verdict marks the criterion `judged` and names the guarantees that are only judged
- [ ] AC3: **Given** a criterion with at least one citing guarantee marked `failing`, **when** analyze reports, **then** the verdict marks the criterion `failing` and names the failing guarantees
- [ ] AC4: **Given** a criterion with any evidence mark, **when** analyze judges from the code whether the criterion is met, **then** the mark does not change that judgment, and the mark alone adds no finding
- [ ] AC5: **Given** an epic with no decision record, or one filed before this change, **when** analyze runs, **then** no criterion gets an evidence mark and the rest of the verdict is the same as before

### Story #1205: Analyze flags a criterion no guarantee cites

- **story_type:** user
- **size:** S

**As a** lead reading an analyze verdict, **I want** criteria that no guarantee cites to be listed as coverage gaps, **so that** I can see which promised behaviour the decision record never covered.

#### Acceptance Criteria

- [ ] AC1: **Given** a decision record filed after this change, **when** analyze runs and no guarantee cites a criterion that carries an ID, **then** the verdict lists that criterion by its ID as a coverage gap
- [ ] AC2: **Given** a verdict whose only open items are coverage gaps, **when** the lead merges and closes the epic, **then** the gaps block neither step and need no answer
- [ ] AC3: **Given** a pull request that covers some of the epic's stories, **when** analyze runs on it, **then** it lists coverage gaps only for the stories that pull request covers
- [ ] AC4: **Given** an epic with no decision record, or one filed before this change, **when** analyze runs, **then** it lists no coverage gap

## Assumptions

- Tests keep carrying only guarantee tags, so a criterion gets evidence only through a guarantee
- The guarantee marks from #1087 are used as they are, with no new mark and no change to how a guarantee earns one
- A criterion without an ID cannot be cited, so it is never listed as a coverage gap; analyze keeps listing it as a check by hand

## Out of Scope

- Assurance class, `nexus verify`, and a close refusal on class
- Adding criterion citations to decision records filed before this change
- Warning about an uncited criterion at the decision-record stage, before the record is approved
- Copying criterion evidence or coverage gaps into the close record

## Open Questions

## Implementation Sequence

| Issue | blocked_by |
|---|---|
| #1203 | none |
| #1204 | #1203 |
| #1205 | #1203 |
