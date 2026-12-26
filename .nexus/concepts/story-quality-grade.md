---
title: "Story Quality Grade"
aliases: ["model grade", "model grader", "grading rubric", "rubric fingerprint", "missing grade"]
touches: ["eval-github-fake", "eval-suite-run", "eval-baseline"]
last_updated_by: "#1292"
status: active
verification: verified
---

# Story Quality Grade

After an eval trial that filed stories, a model grades the story bodies and their acceptance criteria. The grade is recorded beside the trial's verdict and never changes it.

## How It Works

The rubric is two sections of the epic gate agent, on acceptance-criteria quality and on story well-formedness. They are read from the checkout each time grading runs. Each grade records a fingerprint of the rubric text, because grades made under different text cannot be compared.

The grader makes one call for all the stories of a trial, because the rubric also asks whether two stories are the same deliverable. It gets the rubric and the bodies under neutral labels, with no tools and no settings. It names each faulted story and the rule it fails. A body that does not state its story type or size is not faulted for that.

A call that fails is tried once more, then recorded as a missing grade with its cause. Continuing the suite run grades again from the kept records, without running the stage again. Trials run on Sonnet 5.6, and Opus 5.6 grades.

## Key Invariants

1. The grader sees no title, issue number, label or link.
2. A grade never changes a pass, a fail or an error.
3. No second copy of the rubric exists. A missing rubric section stops the grading and is named.
4. A trial that filed no story makes no grading call.
5. The ordinary test run makes no grading call.

## Integration Points

- [eval-github-fake](eval-github-fake.md) — the record of GitHub calls holds the filed bodies to grade.
- [eval-suite-run](eval-suite-run.md) — fills missing grades on continue, for trials that passed or failed.
- [eval-baseline](eval-baseline.md) — is refused while a grade is missing or the grades used different rubric texts.

## Decision Log

### 2026-12-26 — #1292 — A model grades story quality only, from the epic gate's own rubric

Code can check which issues were filed but not whether their criteria are good. Refuted: running the epic gate agent on the filed stories, because it reads a whole draft and reports on more than story quality. A failed grading call leaves the trial's verdict alone, because a stage run costs far more than a grading call. Refuted: marking such a trial as an error, which throws away a sound verdict. A check with a real model call proves that a system story without a measure is faulted. After the baseline was recorded, one instruction was added so the grader states the rule and not its section heading. No grade in the baseline held a fault, so none is affected.
