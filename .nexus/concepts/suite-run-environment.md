---
title: "Suite Run Environment"
aliases: ["environment stop", "environment problem", "suite temporary folder", "full disk", "free space check"]
touches: ["implement-suite-retry", "implement-story-check", "implement-run-branch", "test-run-command", "pr-worktree"]
last_updated_by: "#1440"
status: active
verification: verified
---

# Suite Run Environment

Every run of the declared test command gets its own temporary folder, which is removed when the run ends. A run that finds or leaves too little free disk space ends in an environment stop. An environment stop says nothing about the code, so it never counts against a story.

## How It Works

The test-run command and every suite point of the implement command share one way to run the suite. It makes a fresh folder outside the checkout, points the command's temporary-folder variables at it, and puts the test report inside it. The folder is made under the declared worktree base, apart from the worktrees. It is made under the system temporary folder when no base is declared, or when the base is inside the checkout.

A run needs 256 MiB free on the folder's disk. With less, the command does not run. Free space is measured again after a failed run, before the folder is removed. Too little space at either point is an environment stop, and so is a folder that cannot be made. The stop names the problem. The implement command then discards what the run left in the checkout, so a re-run is not refused for a dirty tree.

## Key Invariants

1. A run that exits with success is a pass, however little space is left.
2. An environment stop is never retried and never reported as a real failure. No result is posted for it.
3. A story commit at an environment stop stays on the local run branch, unpushed, and a re-run checks it again.
4. The worktree base is read from the main checkout, once per process, so a story's commit cannot move the folder.
5. Free space that cannot be read never blocks a run.
6. A folder that cannot be removed is reported and does not change the run's outcome.
7. A later run removes folders an interrupted run left under the worktree base once they are a day old. It removes nothing from the system temporary folder.

## Integration Points

- [implement-suite-retry](implement-suite-retry.md) — runs each attempt this way, and stops without a retry at an environment stop.
- [implement-story-check](implement-story-check.md) — keeps the story's commit when its suite run ends in an environment stop.
- [implement-run-branch](implement-run-branch.md) — refuses in the preflight, and leaves the branch as it was, at an environment stop.
- [test-run-command](test-run-command.md) — runs the suite this way at a pull request's head, and posts nothing at an environment stop.
- [pr-worktree](pr-worktree.md) — resolves the worktree base the temporary folders are made under.

## Decision Log

### 2027-01-01 — #1440 — A full disk no longer counts against a story, and each run gets its own temporary folder

Leftovers from test runs filled a small in-memory temporary disk. The test report could not be written, and every retry met the same full disk. The implement command then reported a real failure that named no test and moved a story's commit off the run branch, although nothing showed the story was at fault. A folder of its own for each run stops leftovers from building up, and the worktree base puts it on a disk the operator chose. One threshold serves before and after a run. A false positive only keeps the commit for a re-check, while a false negative rejects good work. An interrupt skips the folder's removal, and nothing ages the worktree base as the system temporary folder is aged, so a later run removes old folders there.
