---
title: "Eval Baseline"
aliases: ["recorded baseline", "baseline comparison", "not discriminating", "like for like", "cut-short trial"]
touches: ["eval-suite-run", "eval-cost-counts", "story-quality-grade", "epic-regression-suite", "epic-target-suite"]
last_updated_by: "#1310"
status: active
verification: verified
---

# Eval Baseline

The eval baseline is one committed record of a complete run of both eval suites on one clean commit. A maintainer compares a later suite run with it to see what a change to the epic stage did to behaviour and cost.

## How It Works

The suite tool writes the record from two complete run results. It holds, for each of the 42 trials, the verdict, the model grade, tokens, turns and files read. It also holds the commit, both models, the rubric fingerprint and the size of the stage file. It names target tasks that passed all three trials as not discriminating, and regression tasks that did not pass all three. The tool prints a readable view on request.

A comparison covers one suite. For each task it gives the change in all-pass, the middle value and range of tokens and of turns, and the files added and removed. Files known only from uncertain reads are listed apart.

It marks a trial that was cut short, because a run that ends early looks cheap. It does not notice a stage that ended successfully but too soon. It states a changed model and lists tasks the baseline does not hold.

## Key Invariants

1. The record is written only by the tool, and an existing baseline is never replaced.
2. No baseline is written from an incomplete run, a missing grade, uncommitted changes, or runs that differ in commit, model or rubric.
3. An incomplete later run is not compared.
4. When one trial's count is not available, the middle value is not available either.

## Integration Points

- [eval-suite-run](eval-suite-run.md) — supplies the two complete results, and each later result to compare.
- [eval-cost-counts](eval-cost-counts.md) — supplies tokens, turns and files read for each trial.
- [story-quality-grade](story-quality-grade.md) — supplies each trial's grade and the rubric fingerprint.
- [epic-regression-suite](epic-regression-suite.md) — ten of its eleven tasks form one half of the record; the finish task was added later and has no value here.
- [epic-target-suite](epic-target-suite.md) — its four tasks form the other half.

## Decision Log

### 2026-12-26 — #1292 — One structured record, compared by the middle of three trials

The later epics of #746 need a fixed point to compare with. Refuted: a readable report committed beside the data, because two copies can disagree. The middle value is used because one slow trial moves a mean. Refuted: means, which one retry loop would dominate. Three trials cannot prove a small saving, so the ranges are shown and the maintainer judges. For the first baseline, the regression and target suites ran side by side for about half an hour, although the record says trials run one at a time. The lead accepted this: each suite ran its own trials in order, no trial ended as an error, and the record compares tokens, turns and files, not time. Any effect on the counts was not measured.

### 2026-12-29 — #1310 — The regression suite gained a task the baseline does not hold

The task that finishes a partly filed run was added after the baseline was recorded, and it could not pass on the stage as it was then. A comparison names it as a task the baseline does not hold. The record itself is unchanged.

The full comparison made after the epic stage moved to the filing command is a comment on #1321, because the run folders it is printed from live outside the checkout. Refuted alternative: commit the printed comparison as a file.
