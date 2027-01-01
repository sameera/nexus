---
title: "Test-Run Command"
aliases: ["test-run command", "nexus test-run", "test-run result"]
touches: ["guarantee-evidence", "implement-suite-retry", "implement-fix-loop", "unattended-epic-implementation", "suite-run-environment"]
last_updated_by: "#1440"
status: active
verification: verified
---

# Test-Run Command

A separate test-run command, with no model, runs the declared test command at a pull request's head on a clean checkout. It posts the result as a marked comment on the pull request. Analyze reads that comment to state, per guarantee, whether a named test passed or failed at the head.

## How It Works

The command reads the declared test command from the base branch's settings unless the lead names one. It posts the head, the exit status and each named test's outcome, read from a fresh report file, as a marked comment on the pull request. The suite runs in its own temporary folder. Before every analyze round the implement command does the same, repeats a failing suite at most twice, and posts only the last attempt's result. On a hand-built pull request, the lead runs the command.

## Key Invariants

1. The command run by hand runs the suite once and posts that run's result, unless the run ends in an environment stop. It never retries.
2. The command refuses, and posts nothing, when the checkout is not clean or is not at the pull request's head.
3. A test command that writes no report still has its exit status posted, and the result says that no named test counts.
4. An environment stop posts nothing, and the command exits as failed.

## Integration Points

- [guarantee-evidence](guarantee-evidence.md) — computes every guarantee's test result from the result this command posts.
- [implement-suite-retry](implement-suite-retry.md) — runs each attempt before an analyze round without posting, then posts the last attempt's result.
- [implement-fix-loop](implement-fix-loop.md) — posts this command's result for the head before each round's analyze.
- [unattended-epic-implementation](unattended-epic-implementation.md) — the command that runs the suite this way before every analyze round.
- [suite-run-environment](suite-run-environment.md) — the temporary folder and free space each run needs, and the environment stop that posts nothing.

## Decision Log

### 2026-12-19 — #1257 — Split from guarantee-evidence

Epic #1257 made the implement command post only the last attempt of a retried suite, and the record's rewrites took guarantee-evidence over its word cap. How the test-run command runs the suite and posts its result moved here, with its three aliases. A task that changes how the suite is run and its result posted does not need the mark rules, and a task that changes how a mark is computed does not need the command's checks. The reason for posting only the last attempt is in the #1257 entry on guarantee-evidence.

### 2026-12-20 — #1272 — The command's text stops saying a guarantee is marked judged

Epic #1272 removed the judged grade, so the command's no-report reason and its help line no longer say that every guarantee is marked judged. Analyze now reads this command's result to state whether each guarantee's named test passed or failed. The command runs, gates and posts exactly as before. Refuted alternative: leave the command untouched. It keeps the epic's boundary whole, but the lead would read two contradicting statements on the same pull request.

### 2027-01-01 — #1440 — A run on a full disk posts no result

A failure caused by a full disk says nothing about the code at the head, so posting it would put a misleading result where analyze reads one. The command now names the disk, posts nothing and exits as failed. This entry also records the new link to suite-run-environment.
