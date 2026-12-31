---
feature: "Landed Change Intake"
feature_issue: "#1215"
feature_path: docs/features/landed-change-intake
epic: "Every epic filed names its feature when features are issues"
slug: epics-name-their-feature
created: 2026-12-31
type: enhancement
complexity: M
complexity_drivers: [two M stories of which the second waits on the first, the refusal covers three filing paths plus close and the decision review, the intake gate gains a new feature for each follow-up, the intake gate changes a rule recorded on a concept page]
concepts: ["backlog-stub", "feature-issue-migration", "decision-record", "intake-approval-gate", "publishing-config-resolution", "issue-sourced-planning", "epic-approval-gate"]
link: "#1430"
record: "#1435"
record_state: closed
---

# Epic: Every epic filed names its feature when features are issues

## Description

Some repositories record their features as GitHub issues. In those repositories, an epic belongs to a feature only when it names that feature's issue. Today an epic or an unplanned epic can be filed without naming one. Such an epic is missing from the feature's list of epics and unplanned epics, and the migration of features to issues never reports complete while it exists.

One hub that moved its features to issues had 158 epics. 25 of them named no feature, and 17 of those were follow-ups filed by `/nxs.intake`. Someone had to place each one by hand. Intake now asks for a feature, but the lead can still leave it empty, and one answer covers every follow-up even when they belong to different features.

After this epic, the lead settles a feature for each follow-up at the intake gate, and can name a new feature when none fits. The filing commands refuse an epic that names no feature, `nexus close` stops before it would file one, and `/nxs.decision-review` names a feature on every epic it creates. No Nexus stage then files an epic without a feature.

## Success Metrics

- Where features are issues, every epic and unplanned epic that a Nexus command or stage files after this ships is listed under a feature. The unplanned epics of a split are an exception in a workspace that keeps epics and stories in two repositories (#1434). So is an epic that the list misses because of its issue type (#1436).
- No follow-up that intake files as an epic has to be placed under a feature by hand afterwards.

## Personas

Per `docs/product/context.md`.

## Smallest Usable Version

Each intake follow-up names its own feature; The filers refuse an epic with no feature

## User Stories

### Story #1432: Each intake follow-up names its own feature

- **story_type:** user
- **size:** M

**As a** lead recording a landed change, **I want** to settle a feature for each follow-up I keep, **so that** every epic filed from the change appears under the right feature.

#### Acceptance Criteria

**Reason for six:** a follow-up has separate outcomes at the gate (filed under an existing feature, filed under a new one, not filed), and two criteria protect behaviour that must not change.

- [ ] AC1: **Given** features are issues and two kept follow-ups that belong to different features, **when** the lead approves the intake with a feature chosen for each, **then** each is filed as an unplanned epic that names its own feature
- [ ] AC2: **Given** features are issues and a kept follow-up that fits no existing feature, **when** the lead names a new feature for it and approves, **then** the new feature's issue is filed and the follow-up is filed as an unplanned epic that names it
- [ ] AC3: **Given** features are issues and a kept follow-up that is to be an epic, **when** the lead approves with no feature named for it, **then** that follow-up is not filed
- [ ] AC4: **Given** features are issues and at least one kept follow-up, **when** the intake gate is shown, **then** it states for each follow-up whether it will be filed or not filed, and under which feature, and the lead can change each one before approving
- [ ] AC5: **Given** a landed change whose own feature the lead leaves empty, **when** the lead approves, **then** the change is still recorded with no feature
- [ ] AC6: **Given** a repository that keeps features in the docs tree, **when** an intake with kept follow-ups is approved, **then** the follow-ups are filed as they are today

#### Notes

The feature settled for the landed change and the feature settled for each follow-up are separate answers. The landed change is recorded in an intake entry and is never filed as an issue. Every follow-up that is filed is an unplanned epic, however small the work. A new feature is filed the way `/nxs.epic` already files one.

### Story #1433: The filers refuse an epic with no feature

- **story_type:** user
- **size:** M

**As a** lead filing planned or deferred work, **I want** the filing commands to refuse an epic that names no feature, **so that** no epic goes missing from its feature's list.

#### Acceptance Criteria

**Reason for six:** close and the decision review each reach an epic by a path the two filing criteria do not cover, and two criteria protect behaviour that must not change.

- [ ] AC1: **Given** features are issues and a batch in which one unplanned epic names no feature issue, **when** the batch is filed, **then** the whole batch is refused, the refusal names that item, and nothing is written to GitHub
- [ ] AC2: **Given** features are issues and an epic draft that names no feature, **when** it is filed as a new epic or onto the issue of an unplanned epic, **then** it is refused, the refusal says that the feature is missing, and nothing is written to GitHub
- [ ] AC3: **Given** features are issues and an epic that names no feature and has approved deferred scope to file, **when** the lead runs `nexus close` on it, **then** close stops before it creates or writes anything and says that the epic must name a feature
- [ ] AC4: **Given** features are issues, **when** `/nxs.decision-review` creates an epic or an unplanned epic, **then** the new issue names a feature, and no epic is created without one
- [ ] AC5: **Given** features are issues, **when** a story, a task, an initiative or a feature that names no feature is filed, **then** it is filed as it is today
- [ ] AC6: **Given** a repository that keeps features in the docs tree, **when** an epic or an unplanned epic is filed, **then** the outcome is the same as today

#### Notes

This story waits on the first one. If the refusal shipped first, an intake whose follow-ups name no feature would fail after the lead had already approved it.

## Assumptions

- Where features are issues, an epic names its feature only when it names the feature's issue. A recorded feature path with no feature issue counts as naming no feature, and so does a feature issue in another repository.
- The intake gate offers the landed change's own feature as the starting answer for each follow-up, and the lead can change it or empty it. The starting answer is empty when the change has no feature.

## Out of Scope

- The feature of the landed change itself, which can still be left empty.
- `/nxs.fix`, which files no issues.
- Repositories that keep features in the docs tree.
- Adding a feature to epics and unplanned epics that were filed without one before this ships.

## Open Questions

## Implementation Sequence

| Issue | blocked_by |
|---|---|
| #1432 | none |
| #1433 | #1432 |
