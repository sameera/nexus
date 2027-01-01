---
title: "Implement Run Branch"
aliases: ["run branch", "implement resume", "resume an implement run", "story commit push"]
touches: ["unattended-epic-implementation", "implement-story-check", "implement-suite-retry", "suite-run-environment"]
last_updated_by: "#1440"
status: active
verification: verified
---

# Implement Run Branch

The unattended implement command builds on one branch named for the epic. A later run continues that branch rather than starting over. Each story commit reaches the remote only after the command has checked it.

## How It Works

The command reads the run branch from the remote and the local copy. A missing branch is created, and an existing branch is continued, and the first output line says the run is resuming. A remote-only branch is copied down, and a local copy behind the remote is brought up to date. Stories that already have their own commit on the branch count as built, so only the remaining stories get a story session. Before any session, a re-run checks every commit the local branch holds and the remote does not, running the declared test command at each, with at most two retries after a failure, and pushes the commits that pass. A story commit that passes only on a retry must also meet the story check's flaky-test rule; a commit that claims no story need not. The preflight also runs the declared test command at the commit the branch starts from: the remote base tip for a new branch, the fork point for an existing one. A failing run is repeated there at most twice, and the preflight refuses on a third failure or an environment stop. That run leaves the checkout clean and on the run branch.

## Key Invariants

1. A story commit is pushed only after it passes the story check. A failed check stops the run.
2. Pushed commits are never rewritten. Every push is a plain push, and a run branch that no longer descends from its last checked commit stops the run.
3. A checked story is on the remote before the next story session starts. A stop after that keeps every story already published.
4. A failed check, or any stop between a story session's end and a passing check, moves the local branch back to the last checked commit, except an environment stop or a failed check that the story check keeps on the local branch, unpushed, for the re-run's resume check. The rejected work, uncommitted edits included, is kept under a named local reference that is never pushed, and the stop message names it. A story session that pushes the run branch itself stops the run.

## Integration Points

- [unattended-epic-implementation](unattended-epic-implementation.md) — the command whose preflight takes up this branch and which pushes each checked story commit to it before the next story session.
- [implement-story-check](implement-story-check.md) — decides whether a story commit is pushed, kept on the local branch unpushed, or set aside.
- [implement-suite-retry](implement-suite-retry.md) — the retry rule for the suite runs at the base commit and at each unpublished commit on a resumed run.
- [suite-run-environment](suite-run-environment.md) — the environment stop, which refuses the preflight and leaves the branch where it was.

## Decision Log

### 2026-11-22 — #1041 — Split from unattended-epic-implementation

Epic #1041 narrowed the preflight's record refusal and took unattended-epic-implementation over its word cap. How the run branch is created, resumed and brought up to date, which stories count as built, and the push rules moved here. A task that changes resuming or pushing does not need the preflight's refusals, and a task that changes the preflight does not need the branch rules. The branch behaviour did not change.

### 2026-11-29 — #1099 — The command checks each story with the suite before it pushes, and sets a failed story aside

A story now counts as done only when the command has seen exactly one new commit, a Closes line naming that story alone, a clean tree and a passing run of the declared test command at that commit. Only then is the commit pushed. The run's guarantees stop depending on a prompt being followed, and no unchecked commit is published. The suite run is local and posts no test-run result, so each story adds one suite run to the run's time. When a check fails, the command moves the local branch back to the last checked commit and keeps the rejected work under a named reference outside the branch namespace. Before this, a resume counted any commit that claimed a story as built and pushed a local branch ahead of the remote, so a re-run would have published a failing commit and skipped its story. The command now moves a local branch pointer, which it never did before; it never rewrites the remote. Refuted alternative: leave the failing commit in place and have the re-run's preflight refuse until the lead removes it. It never moves a branch. It lost because every failing story would then need a manual history edit before a re-run. Refuted alternative: post a test-run result on the pull request for each story. It lost because it adds one comment per story, and the ready rule needs a result only for the head analyze judges.

### 2026-12-05 — #1132 — A local run branch with no commits of its own is not published before the first story

A run branch can already exist locally at the base tip, with no commits and no remote copy. A workspace tool can create one. The command took that branch for unpublished work, because its local tip differed from the absent remote copy. Before the first story session it pushed the empty branch and tried to open the draft pull request. The platform refused a pull request with no commits, so the run stopped and built no story. The command now publishes before the first story only when the re-run check finds at least one commit that the remote does not hold. A branch with none goes straight to the first story session, and the draft pull request opens at the first checked story commit. A branch with real unpublished commits is still checked and pushed before the first session.

### 2026-12-11 — #1151 — A base test in the preflight, and a failure outside the story's files keeps the commit

On one run a flaky test failed on the untouched base. The story was fully built, then rejected, and the next run built it again. The preflight now runs the declared test command at the commit the branch starts from, and the command refuses with the failing tests before any agent session. The base test moves the checkout to that commit, refuses on a dirty tree, and always switches back to the run branch. Refuted alternative: run the suite on the run branch tip. It lost because the tip of a continued branch already holds story commits. When a story check fails only in tests that the test report files under files the story's commit did not change, the commit stays on the local branch, unpushed, and the run stops and names those tests. The re-run checks that commit again before any session. Every other failed check is rejected as before. That includes a check with no test report and a failing test the report files under no file. A reported file counts only when it is a source-file path, so a dotted module name, a test-group title or a package path files the test under no file. A reported file and a changed file match when one path ends with the other on a folder boundary, because a test runner in a subproject reports relative paths. Both rules err toward rejecting. Refuted alternative: run the test command only after each story. It costs no extra suite run. It lost because a failure on untouched code is then found only after a full story build that is thrown away. Every run now pays for one more suite run, and a flaky base blocks the run before any work starts.

### 2026-12-19 — #1257 — A failing suite is run again, and a flaky test in a story's own files fails the story

A test that failed once and passed the next time stopped the run, and a person had to start it again. Every suite run on this branch now uses one rule: after a failure the command puts the checkout back to the tested commit and runs the whole suite again, at most twice more. The question is the same at each point, so the lead learns one behaviour. A suite that cannot be run, or a test run that refuses, still stops the run with no retry. This reverses the reasoning of the #1151 entry on this page, which accepted that a flaky base blocks the run before any work starts. It also narrows the #1099 entry on this page, where one passing run at the commit was enough. A story commit that passes only on a retry fails its check when an earlier failure is in a file the commit changed, cannot be traced to a file, or came from an attempt that named no failing test. A flake in a file the story changed may be a defect the story added. A commit that claims no story is exempt, because no story can be built again for it. Whether a failed commit is kept now depends on the failures of all attempts together, so doubt still sets the work aside. Refuted alternative: run only the failed tests again. It is much faster on a long suite. It lost because the test command is one string the lead declares, and a test that fails only because of test order would pass when run alone.

The record's rewrites took this page over its word cap, so the story check moved to the implement-story-check page: what a story commit must show, the flaky-test rule, and when a failed commit is kept. The retry rule itself is on the implement-suite-retry page. A task that changes what a story commit must pass does not need the resume and push rules, and a task that changes resuming or pushing does not need the check's rules. This entry also records the new links to both pages.

### 2027-01-01 — #1440 — An environment stop leaves the run branch where it was

Moving the branch back after a full disk took a good commit off it, and the lead had to restore the commit by hand. At an environment stop the branch now stays where it is and nothing is pushed, and the next run's resume check tests the commit again. This entry also records the new link to suite-run-environment.
