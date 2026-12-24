**As a** lead running `nexus implement` on a small epic, **I want** each story session to get instructions that fit an epic with no record, **so that** the agent builds what the epic asks and does not look for a design that was never written.

## Acceptance Criteria

- [ ] **Given** an epic with no decision record and no needs-design label, **when** the lead runs `nexus implement` without `--retroactive`, **then** each story session is told that the epic's acceptance criteria bind, and is not told to follow a decision record, or a decision or guarantee from one, or to name tests after guarantees.
- [ ] **Given** such a run, **when** a story session makes a non-obvious choice, **then** its instructions tell it to log the choice and the reason in a decision stub, which the analyze round can read.
- [ ] **Given** such a run, **when** a story needs a choice between viable designs that is costly to reverse, **then** the session's instructions tell it to stop as blocked without a commit, name the choice, and suggest `/nxs.decision-record`.
- [ ] **Given** an epic with an approved record, or a `--retroactive` run, **when** a story session starts, **then** its instructions are the same as before this epic.
