---
title: "Implement Story Check"
aliases: ["story check", "story commit check", "flaky test in a story's own files", "kept story commit"]
touches: ["implement-run-branch", "unattended-epic-implementation", "implement-suite-retry", "suite-run-environment"]
last_updated_by: "#1440"
status: active
verification: verified
---

# Implement Story Check

The unattended implement command checks each story commit before it pushes the commit. The check decides whether the commit is published, kept on the local branch unpushed, or set aside. A story commit whose suite passes only on a retry is not excused for a flaky test in a file that commit changed.

## How It Works

The check runs right after each story session. It runs again when a resumed run finds an unpublished story commit. It looks at the commits since the last checked one, the story the commit claims, the working tree, and the declared test command at that commit. The suite runs under the suite retry rule. When the suite passes only on a retry, the check compares every earlier failure with the files that commit changed, against the commit before it. A commit that claims no story skips that comparison, and its flaky tests are named and excused. When a check fails right after a story session, the failures of every attempt together decide whether the commit is kept or set aside. On a resumed run, a story commit that fails its check is set aside. An environment stop is no failed check.

## Key Invariants

1. A story commit passes only with exactly one new commit since the last checked one, a Closes line naming that story and no other, a clean working tree, and the declared test command passing at that commit within three attempts. When it passes only on a retry, every earlier failure must be in a test filed under a file the commit did not change; otherwise the check fails. A failed check stops the run.
2. A suite that passes only on a retry also fails the check, with the reason stated, when an earlier failure cannot be traced to a source file or an earlier attempt named no failing test.
3. A check right after a story session in which every failed attempt names its failing tests and all of them are filed under files the story's commit did not change keeps the commit on the local branch, unpushed, for the re-run's resume check. Every other failed check sets the work aside.
4. A reported file counts only when it is a source-file path. A reported file and a changed file match when one path ends with the other on a folder boundary.

## Integration Points

- [implement-run-branch](implement-run-branch.md) — pushes a commit that passes this check, and moves the branch back when a failed check sets the work aside.
- [unattended-epic-implementation](unattended-epic-implementation.md) — the command that runs this check after each story session, before the next story starts.
- [implement-suite-retry](implement-suite-retry.md) — the retry rule the check's suite run follows, and the earlier failures this check judges.
- [suite-run-environment](suite-run-environment.md) — the environment stop that ends the check's suite run without judging the commit.

## Decision Log

### 2026-12-19 — #1257 — Split from implement-run-branch

Epic #1257 added the flaky-test rule to the story check and took implement-run-branch over its word cap. What a story commit must show, the flaky-test rule, and when a failed commit is kept moved here. A task that changes what a story commit must pass does not need the resume and push rules, and a task that changes resuming or pushing does not need the check's rules. The reason for the flaky-test rule is in the #1257 entry on implement-run-branch: a flake in a file the story changed may be a defect the story added.

### 2027-01-01 — #1440 — A full disk no longer sets a story's commit aside

A suite that failed on a full disk named no failing test, so the check set the commit aside although nothing showed the story was at fault. An environment stop now keeps the commit on the local branch, unpushed, both after a story session and on a resumed run, and the re-run checks it again. This entry also records the new link to suite-run-environment.
