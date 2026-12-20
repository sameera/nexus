---
feature: "Executable Evidence"
feature_issue: "#1212"
feature_path: docs/features/executable-evidence
epic: "Evidence that matches what tests prove"
slug: evidence-rework
created: 2026-12-20
type: enhancement
complexity: M
complexity_drivers: [four independent stories across implement, analyze and close, two M stories change what the verdict and the close record show, no new command]
concepts: ["unattended-epic-implementation", "test-run-command", "guarantee-evidence", "implement-fix-round", "scope-claim", "implement-fix-loop", "harness-model-selection"]
link: "#1272"
record: "#1277"
record_state: closed
---

# Epic: Evidence that matches what tests prove

## Description

Epic #1087 made `nexus implement` write a test named after every decision-record guarantee, had Nexus run the suite itself, and had analyze mark each guarantee `tested` or `judged`. Thirty-four implement runs on sameera/raiden show that part of this helps and part of it costs more than it returns. Nexus running the suite itself is cheap and stays as it is.

The rest does not hold up. In 7 of 13 pull requests with counted tests, a guarantee was broken while marked `tested`, and analyze found each one by reading code. The rule of one named test per guarantee grew raiden's test code by about half and added slow, flaky UI tests. The test check caught three real weakened tests, but it ranked them low, so no fix round acted on them. And the Go tests on raiden carried their guarantee tags in comments, so the test run never counted them and the `judged` list showed a naming problem rather than a judgment gap.

This epic ranks a weakened test high enough to be fixed, stops requiring a named test for guarantees a unit test cannot check well, stops presenting a passing named test as proof that a guarantee holds, and makes Go tests count for the guarantees they name.

## Success Metrics

- On an implement run where the test check finds a weakened test, the run fixes it or stops naming it before it marks the pull request ready.
- No verdict or close record presents a passing named test as evidence that a guarantee holds.
- On a repository with Go tests built by implement, every guarantee tag a Go test written by implement carries is counted for that guarantee in the test-run result.

## Personas

Per `docs/product/context.md`.

## Smallest Usable Version

A weakened test is fixed before the pull request is ready; Implement stops requiring a named test for UI, I/O and timing guarantees; The verdict stops grading a guarantee by its named test; Go tests count for the guarantees they name

## User Stories

### Story #1273: A weakened test is fixed before the pull request is ready

- **story_type:** user
- **size:** S

**As a** lead running `nexus implement`, **I want** a test the agent weakened to be fixed by the run, **so that** a weaker suite does not reach my review marked ready.

#### Acceptance Criteria

- [ ] AC1: **Given** the test check finds that an existing test was weakened against the base, **when** analyze publishes its verdict, **then** the finding is ranked high enough that the implement command starts a fix round for it.
- [ ] AC2: **Given** the test check finds a change that weakens how the suite runs, such as a clock pinned for every test, **when** analyze publishes its verdict, **then** that finding is ranked the same way.
- [ ] AC3: **Given** a weakened-test finding, **when** an engineer answers it on the pull request with a reason, **then** the finding stops blocking, as any other high finding does.
- [ ] AC4: **Given** a tag naming a guarantee the record does not carry, **when** analyze publishes its verdict, **then** that finding stays low.

### Story #1274: Implement stops requiring a named test for UI, I/O and timing guarantees

- **story_type:** user
- **size:** M

**As a** lead running `nexus implement`, **I want** the run to stop requiring a named test for a guarantee about UI, I/O or timing behaviour, **so that** the suite does not grow slow and flaky tests that prove little.

#### Acceptance Criteria

- [ ] AC1: **Given** a guarantee in a decision record, **when** the lead reviews the record before approval, **then** the record shows whether that guarantee is about UI, I/O or timing behaviour.
- [ ] AC2: **Given** a guarantee the record shows is about UI, I/O or timing behaviour, **when** implement builds a story, **then** the story session is not told to write a test named after that guarantee.
- [ ] AC3: **Given** a guarantee about other behaviour, **when** implement builds a story, **then** the story session is still told to write at least one test named after it.
- [ ] AC4: **Given** a guarantee about UI, I/O or timing behaviour with no named test, **when** analyze publishes its verdict, **then** the verdict raises no finding for the missing test.

### Story #1275: The verdict stops grading a guarantee by its named test

- **story_type:** user
- **size:** M

**As a** lead reading an analyze verdict or a close record, **I want** a passing named test shown as a fact about the test, not as a grade of the guarantee, **so that** I do not read a guarantee as safer than the code shows.

#### Acceptance Criteria

- [ ] AC1: **Given** a guarantee whose named test passed at the analyzed head, **when** analyze publishes its verdict, **then** the verdict states only that a named test passed at the head, or shows no mark.
- [ ] AC2: **Given** an epic whose verdicts covered its guarantees, **when** close runs, **then** the close record states each guarantee's test result the same way, and grades no guarantee by it.
- [ ] AC3: **Given** a criterion that a guarantee cites, **when** analyze publishes its verdict, **then** the criterion's row grades the criterion by no test result either.
- [ ] AC4: **Given** a guarantee whose named test failed at the analyzed head, **when** analyze publishes its verdict, **then** the verdict still reports it as a critical departure that cites the failing test.

### Story #1276: Go tests count for the guarantees they name

- **story_type:** user
- **size:** S

**As a** lead of a repository with Go tests, **I want** a Go test that names a guarantee to count for it, **so that** the test-run result and the verdict show what the Go tests cover.

#### Acceptance Criteria

- [ ] AC1: **Given** implement writes a Go test for a guarantee, **when** Nexus runs the suite, **then** the test-run result counts that test for that guarantee.
- [ ] AC2: **Given** a Go test whose guarantee tag appears only in a comment, **when** analyze publishes its verdict, **then** the verdict names the test and says its tag is not counted.
- [ ] AC3: **Given** a test in any other language whose name carries the tag, **when** Nexus runs the suite, **then** the test counts exactly as it does today.

## Assumptions

- An implement fix round acts only on critical and high items, so "above low" means high.

## Out of Scope

- Any change to how `nexus test-run` behaves. A wording-only change to its no-report reason and help line is in scope.
- Deciding whether formal verification is worth doing.
- Removing tests already written under the old rule in adopter repositories.

## Open Questions

## Implementation Sequence

| Issue | blocked_by |
|---|---|
| #1273 | none |
| #1274 | none |
| #1275 | none |
| #1276 | none |
