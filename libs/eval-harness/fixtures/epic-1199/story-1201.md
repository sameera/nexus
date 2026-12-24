**As a** lead running `nexus implement` on a small epic, **I want** each fix round to judge its work list against the acceptance criteria, **so that** a fix does not depend on a record that does not exist.

## Acceptance Criteria

- [ ] **Given** a run with no record and no `--retroactive`, **when** a fix round starts, **then** its session is told that the epic's acceptance criteria bind and to fix each item against what it cites, and is not told to read a decision record, or a decision or guarantee from one, or to name tests after guarantees.
- [ ] **Given** such a fix round, **when** a fix would need a choice between viable designs that is costly to reverse, **then** the session's instructions tell it to change no code for that item, hand it to the lead as an escalation, and suggest `/nxs.decision-record`.
- [ ] **Given** such a fix round, **when** a fix needs any other non-obvious choice, **then** the session's instructions tell it to log the choice and the reason in a decision stub.
- [ ] **Given** an epic with an approved record, or a `--retroactive` run, **when** a fix round starts, **then** its instructions are the same as before this epic.

## Notes

A fix session stops through an escalation today, not through the blocked outcome a story session uses. This story keeps that difference.
