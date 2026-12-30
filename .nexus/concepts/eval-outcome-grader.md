---
title: "Eval Outcome Grader"
aliases: ["outcome grader", "shared graders", "expected issues", "approval stop", "clean-body grader", "run-folder grader", "issue write"]
touches: ["stage-eval-trial", "eval-gate-script", "eval-github-fake", "epic-regression-suite", "razor-enforcement", "planning-run-folder", "eval-trial-verdict", "epic-target-suite"]
last_updated_by: "#1310"
status: active
verification: verified
---

# Eval Outcome Grader

An outcome grader is a plain check that reads a finished trial's records and returns the reasons the trial fails. Each eval task names only the graders that apply to it. Graders judge what the stage did, never how it worded its text, and they make no model call.

## How It Works

Graders run after the stage ends. They read the ordered record of gate answers and GitHub calls, the transcript and the scratch repository.

A task describes the issues it expects by kind, order, count, parent and labels. A count is exactly one, one or more, or at most one. The kind comes from the classification labels on the create. The parent comes from the sub-issue links the run made.

The consent check looks for issue creates, edits, comments and closes made before the last answer of the approval stop. The task names which stop that is. A label created or a dependency added before approval is not detected.

The clean-body check runs the checkout's own checker over every body sent with an issue create, edit or comment. The run-folder check asks the toolkit which planning folders remain. A task expects the folder removed or kept, or does not judge it.

A task lists apart its checks of what must exist by the end. After a refused question, their reasons are marked as following from it. A grader that cannot run is named and makes the trial an error.

## Key Invariants

1. A grader makes no model call.
2. Expected issues are never described by title.
3. The first difference from the expected kinds, order or counts fails the trial and is named.
4. An expected issue under another parent, or with other labels than the task states, fails the trial.
5. An issue create, edit, comment or close before the approval stop's last answer fails the trial, and the first one is named.
6. The clean-body and run-folder checks use the checkout's own commands and hold no second copy of those rules.

## Integration Points

- [stage-eval-trial](stage-eval-trial.md) — runs the task's graders after the stage ends and adds each reason to the verdict.
- [eval-gate-script](eval-gate-script.md) — the consent check measures from the last answer of a stop the script names.
- [eval-github-fake](eval-github-fake.md) — supplies each recorded call with its bodies and the answer it was given, which gives issue numbers and parents.
- [epic-regression-suite](epic-regression-suite.md) — ten of its eleven tasks are judged by these graders; its finish task names the answer to finish as the stop the consent check measures from.
- [razor-enforcement](razor-enforcement.md) — the clean-body check runs this shared checker, so a rule change moves the grader too.
- [planning-run-folder](planning-run-folder.md) — the run-folder check judges whether this folder was removed or kept, through the toolkit's own listing.
- [eval-trial-verdict](eval-trial-verdict.md) — each grader's reason carries its check's name into the verdict; a grader that cannot run makes an error.
- [epic-target-suite](epic-target-suite.md) — two of its tasks also use the shared graders, beside their own changed-behaviour check.

## Decision Log

### 2026-12-24 — #1291 — Shared graders judge outcomes, with no titles and no second copy of a rule

The model writes titles and the number of stories fresh on every run, so expected issues are stated by kind, order, count, parent and labels. Refuted: pinning the exact titles and count from one recorded run, which fails whenever the model words a story differently. The consent check counts every issue write and starts from the stop the task names. The first answered stop may only be a resume question, and planning a stub edits an issue instead of creating one. Refuted: counting every write, API mutations and label creation included, because one read misclassified as a write would fail a correct stage. The clean-body check runs the checkout's checker. Refuted: a list of forbidden tokens kept by the grader, which would drift from the rules the stage is held to. The run-folder check uses the toolkit's listing. Refuted: asserting the exact path and file list, which would fail on a harmless layout change. Each task holds a list of graders that the runner applies. Refuted: one expectation object the runner interprets, or grading in each eval file after the trial.

### 2026-12-26 — #1292 — Checks of how a run ended are kept apart, and a broken grader is an error

A refused question ends a run early, so issues that must exist by the end are missing for that reason alone. Those reasons stay in the result, marked as following from the refusal, so they do not hide which check failed. Refuted: a grader that reports nothing after a refusal, which drops true reasons. A grader that cannot run used to fail the trial. It now makes the trial an error, because it proves nothing about the stage.

### 2026-12-29 — #1310 — The regression suite now has eleven tasks

The epic regression suite gained a task that finishes a partly filed run, so its count on this page was out of date. The new task gives the consent check the answer to finish as its stop, which the check already accepted as an input. Nothing about this page's own behaviour changed.
