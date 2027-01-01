---
title: "Implement Suite Retry"
aliases: ["suite retry", "flaky test", "flaky line", "suite point", "unstable environment", "head wait"]
touches: ["unattended-epic-implementation", "implement-fix-loop", "implement-run-branch", "implement-story-check", "test-run-command", "suite-run-environment"]
last_updated_by: "#1440"
status: active
verification: verified
---

# Implement Suite Retry

The unattended implement command runs the declared test suite at four suite points, and it runs a failing suite again before it stops. A suite point ends after the first passing attempt, the third failure or an environment stop. Every flaky test a retry excused is named in the output and in one line of the pull request's status section.

## How It Works

The four suite points are the base commit, each unpublished commit on a resumed run, a story's commit after its session, and the pull request head before an analyze round. After a failed attempt the command records each failing test with its file. It discards every uncommitted change the attempt left, except files git ignores, confirms the checkout is at the tested commit, and runs the whole suite again. Before an analyze round the command first waits for GitHub to report the pushed commit as the pull request head, and it posts only the last attempt's result. Three failures end in one of three ways: a real failure naming the tests that failed in all three, an unstable environment naming each attempt's failing tests, or a real failure because an attempt named no failing test. The flaky line gives each excused test's suite point and commit, and it is written when the draft pull request opens.

## Key Invariants

1. An environment stop, a suite that cannot be run, a test run that refuses, and a result that cannot be posted each stop the run with no retry.
2. Two failures are the same test only when the test name and the reported file both match. An unfinished suite counts as naming no test, even with a partial report.
3. When the checkout cannot be restored before a retry, the run stops and says so.
4. Each analyze round adds at most one test-run result to the pull request, and that result states the outcome of the last attempt.
5. When the pull request head does not equal the pushed commit within three minutes, the run stops and names the pushed commit, the reported head and the timeout.
6. No rewrite of the status section drops the flaky line, and a re-run keeps the entries the line already holds.
7. Before an analyze round, a flaky test never stops the run, whichever file it is in.

## Integration Points

- [unattended-epic-implementation](unattended-epic-implementation.md) — the command whose suite points follow this rule, and whose status section carries the flaky line.
- [implement-fix-loop](implement-fix-loop.md) — runs this rule at the head before each round's analyze; three failures stop the loop.
- [implement-run-branch](implement-run-branch.md) — runs this rule at the base commit and at each unpublished commit on a resumed run.
- [implement-story-check](implement-story-check.md) — judges the earlier failures when a story commit's suite passes only on a retry.
- [test-run-command](test-run-command.md) — runs each attempt before an analyze round without posting, so only the last attempt is posted.
- [suite-run-environment](suite-run-environment.md) — the folder and free space each attempt runs with, and the environment stop that ends a suite point without a retry.

## Decision Log

### 2026-12-19 — #1257 — Split from implement-fix-loop and unattended-epic-implementation

Epic #1257 added a retry rule at all four suite points, and the record's rewrites took implement-fix-loop and unattended-epic-implementation over their word caps. The retry rule, its three endings, the checkout restore and the flaky line are stated here once. The head wait moved here from implement-fix-loop with its invariant and alias, because the command waits for the head only so that the suite runs at the pushed commit. A task that changes how a suite run is retried does not need the analyze rounds or the story loop. The reasons for the rule are in the #1257 entries on unattended-epic-implementation and implement-run-branch: a test that failed once and passed the next time stopped the run, and one rule at every point gives the lead one behaviour to learn.

### 2027-01-01 — #1440 — An environment stop ends a suite point without a retry

A full disk made all three attempts fail the same way, and the run then called it a real failure because no attempt named a test. A retry on the same full disk cannot pass, so an environment stop now ends the suite point at once and has its own ending. This entry also records the new link to suite-run-environment.
