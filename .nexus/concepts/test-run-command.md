---
title: "Test-Run Command"
aliases: ["test-run command", "nexus test-run", "test-run result"]
touches: ["guarantee-evidence", "implement-suite-retry", "implement-fix-loop", "unattended-epic-implementation"]
last_updated_by: "#1257"
status: active
verification: verified
---

# Test-Run Command

A separate test-run command, with no model, runs the declared test command at a pull request's head on a clean checkout. It posts the result as a marked comment on the pull request. Analyze reads that comment to set each guarantee's evidence mark.

## How It Works

The command reads the declared test command from the base branch's settings unless the lead names one. It posts the head, the exit status and each named test's outcome, read from a fresh report file, as a marked comment on the pull request. Before every analyze round the implement command does the same, repeats a failing suite at most twice, and posts only the last attempt's result. On a hand-built pull request, the lead runs the command.

## Key Invariants

1. The command run by hand runs the suite once and posts that run's result. It never retries.
2. The command refuses, and posts nothing, when the checkout is not clean or is not at the pull request's head.
3. A test command that writes no report still has its exit status posted, and the result says that no named test counts.

## Integration Points

- [guarantee-evidence](guarantee-evidence.md) — computes every evidence mark from the result this command posts.
- [implement-suite-retry](implement-suite-retry.md) — runs each attempt before an analyze round without posting, then posts the last attempt's result.
- [implement-fix-loop](implement-fix-loop.md) — posts this command's result for the head before each round's analyze.
- [unattended-epic-implementation](unattended-epic-implementation.md) — the command that runs the suite this way before every analyze round.

## Decision Log

### 2026-12-19 — #1257 — Split from guarantee-evidence

Epic #1257 made the implement command post only the last attempt of a retried suite, and the record's rewrites took guarantee-evidence over its word cap. How the test-run command runs the suite and posts its result moved here, with its three aliases. A task that changes how the suite is run and its result posted does not need the mark rules, and a task that changes how a mark is computed does not need the command's checks. The reason for posting only the last attempt is in the #1257 entry on guarantee-evidence.
