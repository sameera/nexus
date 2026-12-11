---
feature: "Unattended Epic Implementation"
feature_path: docs/features/unattended-implementation
epic: "nexus implement ends a run in a ready pull request without wasted rounds"
slug: implement-no-wasted-rounds
created: 2026-12-11
type: enhancement
complexity: M
complexity_drivers: [six changes inside one command, two changes alter invariants of the implement-fix-loop concept page, one change reverses a recorded decision]
concepts: ["unattended-epic-implementation", "implement-fix-loop", "guarantee-evidence", "verdict-layout", "record-revision", "implement-run-branch", "retroactive-implementation"]
link: "#1151"
record: "#1158"
record_state: closed
---

# Epic: nexus implement ends a run in a ready pull request without wasted rounds

## Description

`nexus implement` finds each blocker late, pays full price to find it, and then throws away what it already knew. On epic #263 in the sameera/raiden repository (pull request #270) it took three runs and eight agent sessions (261 agent turns, 45 test commands) and still did not finish.

Run 1 stopped at the first story, because a flaky test failed on the untouched base commit. The story was fully built (57 turns), then rejected, and the next run rebuilt it from scratch. Run 2 stopped after fix round 1, because the command ran the test run before GitHub reported the pushed head. Run 3 stopped at fix round 1 on an escalation. Its second verdict was a full analyze that drew four of seven items from files the fix did not touch, and one escalation held back six fixable items.

This epic makes a run end in a ready pull request without wasted rounds. It does so with six changes: scoped analyze after the first verdict, a ready rule that ends at analyze's own gate, escalation of a record conflict in the round that finds it, fixing the fixable items when one escalates, a test run on the base commit in the preflight, and a wait for the pushed head.

## Success Metrics

- A run whose base commit fails the test command stops before any agent session starts.
- A fix round that changes one file draws open items only from that file and from the items already open.
- A run that has no open Critical or High item and a passing test run for the head ends with a ready pull request.

## Personas

Per `docs/product/context.md`.

## Smallest Usable Version

Use scoped analyze after the first verdict; End the loop at analyze's own gate; Escalate a record conflict in the round that finds it; Fix the fixable items when one escalates; Run the test command on the base commit in the preflight; Wait for the pushed head before the test run

## User Stories

### Story #1152: Use scoped analyze after the first verdict

**As a** lead who runs `nexus implement`, **I want** every analyze round after the first verdict to judge only what changed, **so that** a fix round does not draw a new set of items from files it did not touch.

## Acceptance Criteria

- [ ] **Given** a fix round has committed a change, **when** the next analyze round runs, **then** it runs in the scoped mode and carries the open items of unchanged files from the previous verdict.
- [ ] **Given** a re-run finds a trusted verdict already on the pull request, **when** its first analyze round runs, **then** that round runs in the scoped mode.
- [ ] **Given** a re-run finds no trusted verdict on the pull request, **when** its first analyze round runs, **then** that round is a full run.
- [ ] **Given** the decision record was revised since the newest verdict, **when** an analyze round runs, **then** the round is a full run.
- [ ] **Given** the change is shipped, **when** a reader opens the implement-fix-loop concept page after distill, **then** its 2026-11-22 #991 entry is marked as reversed by this epic.

## Notes

The 2026-11-22 #991 entry gave a revised record as the reason to always run a full analyze. The scoped mode already covers that case, so the reason no longer holds.

### Story #1153: End the loop at analyze's own gate

**As a** lead who runs `nexus implement`, **I want** the pull request marked ready once no Critical or High item is open, **so that** Medium items do not keep the loop running and I decide them myself.

## Acceptance Criteria

- [ ] **Given** the newest trusted verdict for the head has no open Critical or High item and a passing test run exists for that head, **when** the loop evaluates the head, **then** the pull request is marked ready.
- [ ] **Given** the newest trusted verdict has open Medium items and no open Critical or High item, **when** the loop evaluates the head, **then** no fix round runs for the Medium items and they stay listed on the verdict.
- [ ] **Given** a fix round runs, **when** it builds its work list, **then** the list holds the open Critical and High items and no others.
- [ ] **Given** the progress check compares two rounds, **when** it decides whether the round made progress, **then** it compares open Critical and High item IDs only.

## Notes

This changes the ready rule and invariant 3 of the implement-fix-loop concept page. Today the rule is no Critical, High or Medium open.

### Story #1154: Escalate a record conflict in the round that finds it

**As a** lead who runs `nexus implement`, **I want** a fix round to read every record decision and guarantee that governs the code it changes, **so that** a conflict between two decisions stops the run in the round that finds it instead of becoming a departure.

## Acceptance Criteria

- [ ] **Given** a fix round works an item that cites one record decision, **when** another decision or guarantee governs the code the fix changes, **then** the fixer reads that decision or guarantee too.
- [ ] **Given** a fix would need the fixer to choose between two designs, **when** the fixer would write a decision stub, **then** the item is an escalation and no code is changed for it.
- [ ] **Given** the fix prompt is read after this change, **when** a reader searches it, **then** it no longer tells the fixer to read only what an item cites.

### Story #1155: Fix the fixable items when one escalates

**As a** lead who runs `nexus implement`, **I want** a fix round that finds an escalation to still fix every fixable item, **so that** one escalation does not hold back the items that can be fixed.

## Acceptance Criteria

- [ ] **Given** a fix round has two fixable items and one escalation, **when** the round ends, **then** both fixable items are fixed and committed.
- [ ] **Given** a fix round committed fixes and found an escalation, **when** the round ends, **then** the command checks and pushes those commits before it stops.
- [ ] **Given** the commits are pushed, **when** the run stops, **then** the stop report names every escalation with its reason.
- [ ] **Given** a fix round has only escalations, **when** the round ends, **then** the run stops with no commit and no push.

## Notes

This changes invariant 1 of the implement-fix-loop concept page. Today any escalation means the round changes nothing.

### Story #1156: Run the test command on the base commit in the preflight

**As a** lead who runs `nexus implement`, **I want** the test command to run on the base commit before any agent starts, **so that** a test that already fails on untouched code is found before a story is built.

## Acceptance Criteria

- [ ] **Given** the base tip the run branch starts from fails the fixed test command, **when** the preflight runs, **then** the command refuses and shows the failing result before any agent session starts.
- [ ] **Given** the base tip passes the fixed test command, **when** the preflight runs, **then** the run continues to its first story.
- [ ] **Given** a story session ends with a suite that fails only in files the story did not touch, **when** the command checks the session, **then** the session's commit is kept and the run stops for a re-check.

## Notes

A story whose suite fails in a file the story touched is handled by epic #1126, which retries a story that fails its check. This story does not define that case.

### Story #1157: Wait for the pushed head before the test run

**As a** lead who runs `nexus implement`, **I want** the command to wait until GitHub reports the pushed commit as the pull request head, **so that** the test run does not stop on a head that is only out of date.

## Acceptance Criteria

- [ ] **Given** the command has pushed a commit, **when** it is about to start the test run, **then** it first waits until the pull request head equals the pushed commit.
- [ ] **Given** GitHub reports the old head for a short time after a push, **when** the new head appears within the timeout, **then** the test run starts and the run does not stop.
- [ ] **Given** the pull request head never equals the pushed commit within the timeout, **when** the timeout ends, **then** the run stops with a reason that names the pushed commit and the head GitHub reported.
- [ ] **Given** any push in a run, including the push after a fix round, **when** the test run follows, **then** the wait happens first.

## Assumptions

- The timeout is one fixed value of a few minutes at most, stated in the stop reason, so a push that GitHub never reflects stops the run within a short time.
- The test command stays the fixed one the preflight already resolves.

## Out of Scope

- Retrying a failed story in the same session; epic #1126 covers it.
- Parallel stories.
- Any change to how analyze judges code.

## Open Questions

## Implementation Sequence

| Issue | blocked_by |
|---|---|
| #1152 | none |
| #1153 | none |
| #1154 | none |
| #1155 | none |
| #1156 | none |
| #1157 | none |
