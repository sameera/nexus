---
feature: "Executable Evidence"
feature_path: docs/features/executable-evidence
epic: "Executable evidence for decision-record guarantees"
slug: executable-evidence
created: 2026-11-28
type: enhancement
complexity: L
complexity_drivers: [four stories across implement and analyze, three M stories, analyze waits on the test run and the test check in sequence]
concepts: ["decision-record", "approval-brief", "conformance-gate", "concept-store", "unattended-epic-implementation", "nexus-pipeline", "publishing-config-resolution"]
link: "#1087"
record: "#1092"
record_state: closed
---

# Epic: Executable evidence for decision-record guarantees

> ⚠️ **Utilization risk:** assessed L (1–2 weeks). Fills the sprint with no slack for overruns. Watch for scope creep.

## Description

Today no stage runs anything against a decision-record guarantee. Analyze decides whether each guarantee holds by reading code. The unattended implement command trusts the agent's report that the tests passed, so an agent can weaken a test and nobody notices.

This epic links each guarantee to a test that is named after it, and has Nexus run those tests itself. Implement writes at least one test per guarantee with the guarantee's ID in the test name. The command line runs the test suite at the head commit and stops when it fails. Nexus then checks that each named test is real and fits the guarantee it names, using a reviewer other than the agent that wrote it. Analyze then marks each guarantee `tested` when a named test for it passed, and `judged` when no named test exists.

This is the revised plan from the proposal evaluation on #1082. It replaces formal verification for now. The `judged` list it produces shows which guarantees still rest on model judgment, and that list decides whether the larger work in #1081 is worth doing later.

## Success Metrics

- On an epic built by the implement command from a decision record approved before the build, every guarantee in that record has at least one test whose name carries the guarantee's ID; a retroactive run, whose record is written after the build, is exempt from this requirement.
- A failing test suite at the head commit stops the implement run before the pull request is marked ready, in every run.
- Every guarantee in an analyze verdict is marked `tested` or `judged`, unless a failing named test reports it broken.

## Personas

Per `docs/product/context.md`.

## Smallest Usable Version

Implement names tests after each guarantee; Nexus runs the test suite itself at the head commit; Nexus checks that each named test is real and fits its guarantee; Analyze marks each guarantee tested or judged

## User Stories

### Story #1088: Implement names tests after each guarantee

- **story_type:** user
- **size:** S

**As a** lead running the implement command, **I want** every guarantee of the approved decision record to get its own named test, **so that** a reader can find the evidence for a guarantee without reading the code.

#### Acceptance Criteria

- [ ] **Given** an approved record with guarantees, **when** the implement command builds the epic, **then** each guarantee has at least one test whose name contains that guarantee's ID together with the epic's issue number, in the one fixed form Nexus matches.
- [ ] **Given** a guarantee about pure logic, **when** the implement command builds it, **then** at least one of its named tests is a property test.

### Story #1089: Nexus runs the test suite itself at the head commit

- **story_type:** system
- **size:** M

**As a** lead, **I want** Nexus to run the test suite itself instead of trusting the agent's report, **so that** a weakened or failing test cannot reach a ready pull request unnoticed.

#### Acceptance Criteria

- [ ] **Given** an implement run that has built its stories, **when** it checks the build, **then** Nexus runs the test command itself at the head commit, and the run passes only when that command exits 0.
- [ ] **Given** the test command fails at the head commit, **when** the run checks the build, **then** the run stops, names the failing head commit, and does not mark the pull request ready.
- [ ] **Given** a test run finishes, **when** its result is recorded, **then** the result states the head commit and the outcome of each test whose name carries a guarantee ID, so a later stage can read it.

### Story #1090: Nexus checks that each named test is real and fits its guarantee

- **story_type:** system
- **size:** M

**As a** lead, **I want** each guarantee's named tests checked before analyze relies on them, **so that** a `tested` mark means the tests exercise the guarantee and not just the code as written.

#### Acceptance Criteria

- [ ] **Given** a named test that is skipped, disabled or makes no assertion, **when** the check runs, **then** that test does not count as evidence for its guarantee, and the check names the reason.
- [ ] **Given** a named test that was deleted or weakened against the base branch, **when** the check runs, **then** the check reports it against its guarantee.
- [ ] **Given** a guarantee and its named tests, **when** the check runs, **then** a reviewer other than the agent that wrote the tests records whether the tests exercise the guarantee's text, with one reason per guarantee.
- [ ] **Given** the test suite failed at the head commit, **when** the run reaches the check, **then** the check does not run and no review is spent on the failed tests.
- [ ] **Given** a test-run result for the analyzed head, **when** analyze runs, **then** the check runs first, inside analyze, and its result for every guarantee is recorded in the verdict for that same head commit.

### Story #1091: Analyze marks each guarantee tested or judged

- **story_type:** user
- **size:** M

**As a** lead reading an analyze verdict, **I want** each guarantee marked by the kind of evidence behind it, **so that** I can see which guarantees rest on a passing test and which rest only on model judgment.

#### Acceptance Criteria

- [ ] **Given** a guarantee with a passing named test at the analyzed head, **when** analyze runs, **then** the verdict marks that guarantee `tested`, provided the test check found its tests real and fitting.
- [ ] **Given** a guarantee with no named test, or whose tests the test check rejected, **when** analyze runs, **then** the verdict marks that guarantee `judged`.
- [ ] **Given** a guarantee whose named test fails at the analyzed head, **when** analyze runs, **then** the verdict reports that guarantee as broken, citing the failing test.
- [ ] **Given** a pull request built by hand rather than by the implement command, **when** analyze runs on it, **then** its guarantees are marked by the same rule.
- [ ] **Given** an epic whose pull requests carry verdicts with evidence marks, **when** close runs, **then** the close record carries one evidence mark per guarantee, taken from the newest verdict that covered that guarantee, and close refuses nothing because of a mark.

## Assumptions

- Decision-record guarantees already carry stable `G<n>` IDs, so no new ID scheme is needed.
- The repository's test command is the one the implement command resolves today from the invocation or the settings; the fallback in which the implementation agent finds and names a command is removed, and a run with neither refuses before any agent runs.

## Out of Scope

- A formalize stage and Dafny proofs.
- Stable acceptance-criterion IDs, a class field on each guarantee, a `nexus verify` command, and a close refusal on the achieved class.
- Close gating on test results.
- Mutation testing that breaks the code on purpose to confirm a named test fails.

## Open Questions

## Implementation Sequence

| Issue | blocked_by |
|---|---|
| #1088 | none |
| #1089 | none |
| #1090 | #1088, #1089 |
| #1091 | #1089, #1090 |
