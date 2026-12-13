---
feature: "Executable Evidence"
feature_path: docs/features/executable-evidence
epic: "Stable criterion IDs"
slug: stable-criterion-ids
created: 2026-12-12
type: enhancement
complexity: M
complexity_drivers: [four stories across epic filing, decision-record amendment, epic resolution and analyze, two M stories, every later story reads the IDs the first story assigns]
concepts: ["initiative", "backlog-stub", "epic-approval-gate", "issue-kind-classification", "resumable-batch-filing", "issue-sourced-planning", "publishing-config-resolution"]
link: "#1095"
record: "#1173"
record_state: closed
---

# Epic: Stable criterion IDs

## Description

Today a story's acceptance criteria have no names of their own. Analyze refers to a criterion as `AC<k>`, its position in the story's list. When the decision-record stage amends a story, or a lead edits the story issue, a criterion can move, and every `AC<k>` written before the change then points at a different criterion or at none.

This epic gives every acceptance criterion a stable ID scoped to its story, such as `AC2`, which a record or a verdict cites with the story's issue number in front, such as `1089:AC2`. The ID is assigned when the epic is filed and stays with the criterion when its text is amended. Analyze verdicts cite criteria by that ID instead of by position.

This is the first of two epics under initiative #1094. The second, #1096, has decision-record guarantees cite these IDs so analyze can derive which criteria rest on tested guarantees. That work needs IDs that do not move, which is what this epic delivers.

## Success Metrics

- Every acceptance criterion on a story filed after this change carries an ID unique within its story.
- After any number of amendments to a story's criteria, every criterion that existed before keeps the ID it had.
- An epic filed before this change resolves and is analyzed with the same result it had before the change.

## Personas

Per `docs/product/context.md`.

## Smallest Usable Version

Epic gives each criterion a stable ID; Criterion IDs survive amendment; Verdicts cite criteria by ID; Epics without IDs read as before

## User Stories

### Story #1169: Epic gives each criterion a stable ID

- **story_type:** user
- **size:** M

**As a** lead, **I want** every acceptance criterion on a filed story to carry an ID scoped to that story, **so that** a record, a verdict or a person can name one criterion without depending on its position.

#### Acceptance Criteria

- [ ] **Given** an approved epic, **when** its stories are filed, **then** each acceptance criterion on each story issue shows an ID made of `AC` and a criterion number, such as `AC2`
- [ ] **Given** a filed story, **when** its criteria are listed, **then** no two of its criteria share an ID
- [ ] **Given** a filed epic, **when** a later stage rebuilds it from its issue number, **then** the rebuilt epic shows every criterion with the ID its story issue carries
- [ ] **Given** the approval digest, **when** the lead reviews the stories, **then** no criterion ID is shown, because IDs are assigned after the lead's cuts

### Story #1170: Criterion IDs survive amendment

- **story_type:** user
- **size:** M

**As a** lead, **I want** an amended criterion to keep its ID, **so that** everything that cited the criterion before the amendment still names the same criterion after it.

#### Acceptance Criteria

- [ ] **Given** a criterion with an ID, **when** an amendment stated in the epic's decision record rewords it on the story issue, **then** the criterion keeps the same ID
- [ ] **Given** a story whose criteria carry IDs AC1 to AC3, **when** an amendment stated in the epic's decision record removes AC2, **then** AC1 and AC3 keep their IDs and AC2 is never assigned to another criterion of that story
- [ ] **Given** a story whose highest criterion ID is AC3, removed criteria included, **when** an amendment stated in the epic's decision record adds a criterion, **then** the new criterion gets AC4
- [ ] **Given** a lead who edits a criterion's text on the story issue by hand and leaves its ID in place, **when** a later stage rebuilds the epic, **then** the criterion carries the same ID

### Story #1171: Verdicts cite criteria by ID

- **story_type:** user
- **size:** S

**As a** lead reading an analyze verdict, **I want** each criterion finding to name the criterion by its ID, **so that** the finding still points at the right criterion after the story is amended.

#### Acceptance Criteria

- [ ] **Given** an epic whose criteria carry IDs, **when** analyze reports a finding, an unconfirmed item or a check by hand about a criterion, **then** it names the criterion by its ID and not by its position
- [ ] **Given** a verdict that named a criterion by its ID, **when** the story is amended and analyze runs again, **then** the same criterion is named by the same ID
- [ ] **Given** a criterion ID that names no criterion of its story, **when** analyze reads a verdict or an answer that cites it, **then** analyze reports the unknown ID and applies nothing to any criterion

### Story #1172: Epics without IDs read as before

- **story_type:** user
- **size:** S

**As a** lead with epics filed before this change, **I want** those epics to work as they do today, **so that** an epic in flight is not blocked or re-filed by the change.

#### Acceptance Criteria

- [ ] **Given** an epic whose story issues carry no criterion IDs, **when** a later stage rebuilds it, **then** the rebuild succeeds and shows the criteria as they are today
- [ ] **Given** the same epic, **when** analyze runs on it, **then** analyze names criteria by position as it does today
- [ ] **Given** an epic where some story issues carry IDs and some do not, **when** analyze runs, **then** each story's criteria are named by ID or by position according to that story alone

## Assumptions

- Criterion text on a filed story issue changes only by an amendment stated in the epic's decision record, which the lead applies, or by a hand edit
- IDs are not added to stories filed before this change; those stories keep positional names until they are filed again

## Out of Scope

- Guarantees citing criteria, and analyze deriving criterion evidence from guarantees: that is #1096
- Assurance class, `nexus verify`, and a close refusal on class
- Tests carrying criterion IDs in their names; tests keep carrying only guarantee tags

## Open Questions

## Implementation Sequence

| Issue | blocked_by |
|---|---|
| #1169 | none |
| #1170 | #1169 |
| #1171 | #1169 |
| #1172 | #1169 |
