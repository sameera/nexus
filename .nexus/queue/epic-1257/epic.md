---
feature: "Unattended Epic Implementation"
feature_issue: "#1225"
feature_path: docs/features/unattended-implementation
epic: "nexus implement finishes a run when the test suite is flaky"
slug: implement-survives-flaky-suites
created: 2026-12-19
type: enhancement
complexity: M
complexity_drivers: [one retry rule applied at four suite runs, a flaky test must be traced to the files a story changed]
concepts: ["unattended-epic-implementation", "initiative", "guarantee-evidence", "publishing-config-resolution", "implement-fix-loop", "implement-run-branch", "nexus-pipeline"]
link: "#1257"
record: "#1267"
record_state: closed
---

# Epic: nexus implement finishes a run when the test suite is flaky

## Description

`nexus implement` runs the repository's full test suite at four points: at the base commit before any work, on unpublished commits when a run resumes, after each story, and before each analyze round. One failing run at any of them stops the command. The command does not check whether the failure repeats, so a test that fails once and passes the next time needs a person to start the run again.

This epic makes the command find out for itself. It runs a failing suite again at the same commit and stops only when the result says a person is needed.

A retry can hide a real defect that shows only sometimes. So, when it checks a story's commit, the command does not excuse a flaky test in a file that commit changed, and it reports the flakes it did excuse. This is a step towards the unattended pipeline in #1065.

## Success Metrics

- A run whose only suite failures pass on a retry, in files the story did not change, reaches a ready pull request without a person restarting it.

## Personas

Per `docs/product/context.md`.

## Smallest Usable Version

A failing suite is run again before the run stops; A flaky test in the story's own files fails the story

## User Stories

### Story #1258: A failing suite is run again before the run stops

**As a** lead running the pipeline, **I want** the command to run a failing suite again before it stops, **so that** a failure that does not repeat costs no restart.

## Acceptance Criteria

- [ ] AC1: **Given** a suite run that fails at any of the four points, **when** the command handles the failure, **then** it runs the suite again at the same commit, at most two more times, and starts no further attempt after one passes
- [ ] AC2: **Given** a suite that fails and then passes on a retry, **when** the retry passes, **then** the command names the tests that failed, calls them flaky and continues, except where the story check fails because the flaky test is in the story's own files or cannot be traced to a file
- [ ] AC3: **Given** three failed attempts with at least one test failing in all of them, **when** the third attempt ends, **then** the run stops and names those tests as a real failure
- [ ] AC4: **Given** three failed attempts that each say which tests failed, with no test failing in all of them, **when** the third attempt ends, **then** the run stops and says the environment is unstable, naming the tests that failed in each attempt
- [ ] AC5: **Given** three failed attempts where any attempt does not say which tests failed, **when** the third attempt ends, **then** the run stops and reports a real failure

### Story #1259: A flaky test in the story's own files fails the story

**As a** lead running the pipeline, **I want** a flaky test in a file the story changed to fail that story, **so that** a retry does not hide a defect the story added.

## Acceptance Criteria

- [ ] AC1: **Given** a story whose suite passes only on a retry, **when** a test that failed earlier is in a file the story's commit changed, **then** the story check fails and names that test as flaky, both right after the story is built and when a resumed run checks an unpublished story commit
- [ ] AC2: **Given** a story whose suite passes only on a retry, **when** every test that failed earlier is in a file the story's commit did not change, **then** the story check passes
- [ ] AC3: **Given** a story whose suite passes only on a retry, **when** an earlier failure cannot be traced to a file, **then** the story check fails and says why

## Notes

This story decides only that the check fails. Today a failed check stops the run, and what happens to the story's commit then does not change. Once #1127 ships, a failed check goes back to the session that built the story.

## Assumptions

- The number of retries is fixed at two, and no setting changes it.
- Before an analyze round, a flaky test does not stop the run, whichever file it is in. The rule about a flaky test in the story's own files applies only where a story's commit is checked.
- Suite attempts are shown only in the command's output, except that one line of the pull request's status section names the flaky tests a retry excused. Before an analyze round, the pull request still gets one test-run result, from the last attempt.

## Out of Scope

- Typed stop reasons for a scheduler. They stay with #1065.
- Jobs that repair a broken base branch. They stay with #1065.
- A record of repeat flaky tests across runs, and quarantine of those tests. Both stay with #1065.
- Sending a failed story check back to its session. #1127 builds that.

## Open Questions

## Implementation Sequence

| Issue | blocked_by |
|---|---|
| #1258 | none |
| #1259 | #1258 |
