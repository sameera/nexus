---
feature: "Scope Discipline"
feature_path: docs/features/scope-discipline
feature_issue: "#1223"
epic: "The Record Checkpoint Offers to Apply the Changes That Block It"
slug: record-checkpoint-applies-pending-changes
created: 2026-12-13
type: enhancement
complexity: M
complexity_drivers: [the record stage edits epic and story issues for the first time, reverses the never-edits rule from story 791, changes the pre-filing checkpoint]
concepts: ["scope-razor", "decision-record", "cut-gate", "derived-filing-body", "epic-approval-gate", "razor-enforcement", "removal-gate"]
link: "#1188"
record: "#1191"
record_state: closed
---

# Epic: The Record Checkpoint Offers to Apply the Changes That Block It

## Description

A decision record can promise a change to the wording of its epic or of one of its stories. Before filing, `/nxs.decision-record` checks each promised change against the live issue. When the new wording is missing, the checkpoint lists the change as a blocker. The stage never edits the issue, so the lead has to copy the exact wording into GitHub by hand and then run the check again.

That handoff protects an epic owner from having their scope changed by someone else. It protects nobody when the lead running the stage owns the epic. The lead who would approve the edit is already at the checkpoint, and the exact old and new wording is already on screen.

This epic adds an offer to the checkpoint for that case. When the epic owner and the person running the stage are the same GitHub user, the recommended option is to apply the pending changes. The stage edits the issues, checks them again and returns to the checkpoint with those blockers cleared. This reverses one rule from story #791, which said the stage never edits the epic issue or a story issue. The rule still holds when the lead does not choose the offer, and when someone else owns the epic.

## Success Metrics

- A lead who owns the epic clears every pending change whose old wording is on its issue exactly once with one selection, without opening GitHub.
- No epic or story issue is edited in a run where the lead did not select the offer.

## Personas

Per `docs/product/context.md`.

## Smallest Usable Version

Applying the pending changes clears their blockers; The checkpoint recommends applying the changes to the epic's owner

## User Stories

### Story #1189: Applying the pending changes clears their blockers

- **story_type:** user
- **size:** M

**As a** lead who owns the epic, **I want** the stage to apply the wording my record promises, **so that** I do not copy it into GitHub by hand.

## Acceptance Criteria

- [ ] **Given** the epic owner runs the stage and the old wording of each pending change is on its live issue exactly once, **when** the lead chooses to apply them, **then** each issue carries the exact new wording in place of the old, and the rest of its text is unchanged.
- [ ] **Given** the changes were applied, **when** the stage checks the live issues again, **then** each change found there reads as amended with the date checked, its blocker is gone, and the checkpoint is shown again for the lead's decision on the record.
- [ ] **Given** a pending change that replaces wording, and that old wording is not on the issue exactly once, **when** the lead chooses to apply the changes, **then** that issue is not edited for that change, the change stays a blocker, and the stage says why.
- [ ] **Given** an issue edit that fails, **when** the stage checks the live issues again, **then** the stage names the issue, and the change stays a blocker.

## Notes

A promised addition has an empty old wording, so there is nothing to replace. The decision record must say where added wording goes, or leave additions to the lead.

### Story #1190: The checkpoint recommends applying the changes to the epic's owner

- **story_type:** user
- **size:** S

**As a** lead who owns the epic, **I want** the checkpoint to recommend applying the pending changes, **so that** clearing the blockers is the first choice I see.

## Acceptance Criteria

- [ ] **Given** the epic owner and the runner are the same GitHub user and at least one pending change can be applied, **when** the checkpoint asks for a decision, **then** applying the changes is offered as the recommended option.
- [ ] **Given** the offer is shown, **when** the lead reads it, **then** it names each issue that would be edited, with the old and the new wording.
- [ ] **Given** the epic owner and the runner are different GitHub users, or either cannot be determined, or no pending change can be applied, **when** the checkpoint asks for a decision, **then** the offer is absent and the checkpoint behaves as it does today.
- [ ] **Given** the offer is shown, **when** the lead picks any other option, **then** no epic or story issue is edited.

## Notes

The checkpoint question already has four options, which is the most one question can hold. The decision record must settle how the offer fits.

## Assumptions

- "The razor" in the request means the pre-filing checkpoint of `/nxs.decision-record`, where the blockers are listed.
- The epic owner is the GitHub user who opened the epic issue. Nexus epics carry no assignee today.
- "The blockers" are the pending epic and story changes, because only those carry exact wording to apply.

## Out of Scope

- Clearing any other blocker, such as a risk with no promised wording change. The lead still resolves those.
- Applying changes without the lead's selection, including in as-built runs, which skip the checkpoint.
- The Codex version of the stage, which earlier checkpoint changes also took as a separate epic (#809).

## Open Questions

## Implementation Sequence

| Issue | blocked_by |
|---|---|
| #1189 | none |
| #1190 | #1189 |
