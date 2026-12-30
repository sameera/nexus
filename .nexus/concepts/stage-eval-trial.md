---
title: "Stage Eval Trial"
aliases: ["eval harness", "eval trial", "trial folder", "eval target", "boundary fingerprint", "trial verdict"]
touches: ["eval-gate-script", "eval-github-fake", "pointing-install", "epic-approval-gate", "eval-outcome-grader", "epic-regression-suite", "eval-trial-verdict", "eval-cost-counts", "eval-suite-run", "epic-target-suite"]
last_updated_by: "#1310"
status: active
verification: verified
---

# Stage Eval Trial

A trial runs one Nexus stage from start to finish with no person present, in a new scratch repository. It ends with a pass or a fail, or as an error when the harness, the credential or the model service failed. Trials run only under the separate eval target or the suite command, never in the ordinary test run.

## How It Works

A maintainer uses trials to check that an edited stage still behaves, which the spec files cannot show because they only read the stage's text. Each trial gets a new folder outside the checkout and outside the system temporary directory. The folder holds the scratch repository, an empty home, an empty Claude configuration and the trial's records. It is never reused or deleted. The task's seed files go into the scratch repository, written inline or copied unchanged from fixture files kept beside the task. Nexus is then installed as pointers into the maintainer's checkout, so an uncommitted edit is what runs. The environment is built from a short list: the trial home, the trial configuration, a path with the stand-in GitHub command first, and one credential. A trial refuses to start without a credential and names the missing one. One check on every tool call answers questions from the gate script, refuses file writes outside the trial folder and refuses web access. A time limit ends a run that never stops. Before and after the run, the harness compares the checkout and the account's settings and install location.

## Key Invariants

1. No two trials share a folder, repository, home, configuration or record, and every record stays readable after the trial ends.
2. The trial environment carries no GitHub credential and nothing from the maintainer's session except the one credential.
3. The stage runs the checkout's components and the checkout's own Nexus command, uncommitted edits included.
4. A trial that changed the maintainer's checkout, account settings or install location fails and names the change.
5. The ordinary test run collects no trial and makes no model call.
6. A run past its time limit ends as a named failure, unless it was waiting on the model service at that moment, which ends it as an error.
7. A fixture file that is missing, or aimed outside the scratch repository, fails the trial before the stage runs, and the result names the file.

## Integration Points

- [eval-gate-script](eval-gate-script.md) — the permission check answers every question the stage asks from the task's gate script.
- [eval-github-fake](eval-github-fake.md) — comes first on the trial's path, so every GitHub call of the run is recorded and answered without reaching GitHub.
- [pointing-install](pointing-install.md) — each trial installs Nexus into its own empty configuration as pointers into the maintainer's checkout.
- [epic-approval-gate](epic-approval-gate.md) — the first eval task runs the epic stage in intent mode and approves its digest as drafted.
- [eval-outcome-grader](eval-outcome-grader.md) — the task's graders read the finished trial's records, and their reasons join the verdict.
- [epic-regression-suite](epic-regression-suite.md) — eleven tasks for the epic stage, each run as one trial.
- [eval-trial-verdict](eval-trial-verdict.md) — decides from the finished run whether the trial passed, failed or ended as an error.
- [eval-cost-counts](eval-cost-counts.md) — reads the trial's transcript for its tokens, turns and files read.
- [eval-suite-run](eval-suite-run.md) — runs three trials of each task and saves each result when its trial ends.
- [epic-target-suite](epic-target-suite.md) — four more tasks, each run as one trial, two of them from a seeded draft.

## Decision Log

### 2026-12-20 — #1281 — A trial runs a stage unattended in a new, kept folder

A maintainer who changed a stage had no way to check that it still ran. Each trial gets a new folder that is never reused or deleted, so a second trial finds nothing from the first and graders can read the records afterwards. The environment is built from a short list so a shell profile cannot put the installed release or the real GitHub command back on the path. Trials run on the maintainer's subscription through a token set for the eval target, never through a copy of the maintainer's login file. Trials sit under a separate eval target so a maintainer with a credential exported never starts a paid trial from the ordinary run. Refuted: one reusable scratch repository per task, reset before each trial, which is cheaper but silently breaks isolation when the reset misses a path, and stops two trials of one task from running at once.

### 2026-12-22 — #1342 — A trial fails when the stage ends without a completion report

A trial used to pass whenever it collected no failure reason. So a stage that stopped after its gate, and never reached its completion report, still passed. The analyze verdict on #1340 found this as F1. Now a trial fails when the run ends without a successful result, and the verdict names the kind of result it got. A task can also require the completion report. For such a task, the trial fails when the stage's final message does not carry the Blocked on me, Changed and Found headings in that order. The report check runs only when the gate script found nothing wrong, so one failure is not reported twice.

### 2026-12-24 — #1291 — A task can copy fixture files in and name its own graders

A finished discovery is many long files, a drafted epic is a whole folder, and an asset may be binary. Text inside the task definition holds these badly, so a task can name files kept beside it. Refuted: keeping every seed as inline text, which needs no harness change but turns a folder of files into a string no reviewer reads. A bad fixture returns a failed result with a written record. Refuted: throwing before the trial folder is made, as a missing credential does, which leaves no result naming the file. A task also names graders, and their reasons join the verdict.

### 2026-12-26 — #1292 — A trial can end as an error, and a suite command can start one

Forty-two trials run for hours, and a lost credential part-way through must not read as a row of stage failures. So a trial has a third outcome. This narrows two earlier entries: the time limit from #1281 and the missing result from #1342 still fail a trial when the stage is at fault. Refuted: calling every ending without a clean result an error, which would hide a stage that hangs. How a verdict is reached moved to the eval-trial-verdict page, because it is a concept of its own. The account comparison now leaves out the folders Claude Code synchronises by itself, which changed during trials and failed them at random. Every trial runs on Sonnet 5.6 unless another model is named. Refuted: Opus 5.6, which uses more of the usage limit on every full run.

### 2026-12-29 — #1310 — The regression suite now has eleven tasks

The epic regression suite gained a task that finishes a partly filed run, so its count on this page was out of date. Nothing about this page's own behaviour changed.
