---
title: "Eval Suite Run"
aliases: ["suite command", "suite run", "all-pass rate", "continue a suite run", "three trials"]
touches: ["stage-eval-trial", "eval-trial-verdict", "epic-regression-suite", "epic-target-suite", "story-quality-grade", "eval-baseline"]
last_updated_by: "#1310"
status: active
verification: verified
---

# Eval Suite Run

A suite run is one command that runs three trials of every task in one named eval suite, on one commit and one model. It reports which tasks passed all three trials and the suite's all-pass rate.

## How It Works

The suites are regression and target. The command is outside the test framework, because a run lasts hours, must survive a crash and has three outcomes.

Trials run one after another, and each result is saved when its trial ends. A result is saved before its grading call too, so a crash there costs only the grade. An error that would hit every later trial, such as a usage limit, stops the run.

The maintainer continues an incomplete run from its saved folder. Only error trials and trials not yet run are run, and missing model grades are filled in. The checkout is compared before every trial, so an edit made during the run stops it and is named.

A task is all-pass when all three of its trials passed. One failed trial already settles a task as not all-pass. Single trials of one task stay under the eval target.

## Key Invariants

1. A trial that passed or failed is never run again.
2. A run with an error trial, or a trial not run, is incomplete and gives no rate.
3. Continuing is refused on another commit, other uncommitted changes or another model.
4. An unknown suite, an empty suite or a missing credential refuses the run before any trial starts.
5. The ordinary test run starts no suite run.

## Integration Points

- [stage-eval-trial](stage-eval-trial.md) — each of the run's trials is one of these, in its own new folder.
- [eval-trial-verdict](eval-trial-verdict.md) — tells the run which trials are errors and which errors must stop it.
- [epic-regression-suite](epic-regression-suite.md) — one of the two suites, with eleven tasks.
- [epic-target-suite](epic-target-suite.md) — the other suite, with four tasks.
- [story-quality-grade](story-quality-grade.md) — is made after each trial that filed stories, and filled in later when missing.
- [eval-baseline](eval-baseline.md) — is written from one complete run of each suite.

## Decision Log

### 2026-12-26 — #1292 — A plain command runs three trials per task and can be continued

One trial of a model-driven stage can pass by chance. A run of both suites is 42 trials, so starting again after a usage limit could mean it never completes. Refuted: repeating each task three times inside the test framework, which loses the state of an interrupted run and shows an error as a failed test. A decided trial is never run again, so nobody can retry until it passes. Refuted: running several trials at once, because one usage limit would then end several trials.

### 2026-12-29 — #1310 — The regression suite now has eleven tasks

The epic regression suite gained a task that finishes a partly filed run, so its count on this page was out of date. Nothing about this page's own behaviour changed.
