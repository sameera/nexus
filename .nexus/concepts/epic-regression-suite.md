---
title: "Epic Regression Suite"
aliases: ["regression suite", "regression eval", "regression task", "reference task", "closure refusal task", "epic stage evals"]
touches: ["stage-eval-trial", "eval-outcome-grader", "eval-gate-script", "epic-approval-gate", "stub-promotion", "discovery-graduation", "fog-referral-gate", "set-closure-check", "planning-run-folder", "issue-asset-store", "eval-suite-run", "epic-target-suite", "eval-baseline", "finish-offer"]
last_updated_by: "#1409"
status: active
verification: verified
---

# Epic Regression Suite

The epic regression suite is a named list of eleven eval tasks that check whether the epic stage still behaves as it must. Each trial of a task runs the stage once and judges the outcome. A maintainer runs it after changing the stage to see which behaviour broke.

## How It Works

The tasks fall into three groups:

- **Entry modes:** intent approved as drafted, stub promotion, loading a planned epic, and a finished discovery.
- **Paths that must file nothing:** an underspecified intent, a declined approval, and an approved set that is not closed.
- **Paths that file in another way:** an oversized intent filed as stubs under an initiative, a resumed draft that was never filed, a partly filed run that is finished, and a discovery with a declared asset.

The intent task came first and is the reference task. It keeps its own checks; the shared graders judge the other ten.

The closure refusal task resumes a seeded draft, so its story numbers are the same on every trial. The assets task checks that the stage named the file and said who can see it, up to and including the approval question.

Some inputs depend on the model's judgement of sharpness or size, so they sit far from those boundaries. The oversized task does not judge the run folder.

The finish task passes only when the question to finish was asked, exactly the missing stories were created and the folder is gone.

## Key Invariants

1. The reference task's input, script and checks stay unchanged, and the shared graders do not judge it.
2. A task checks outcomes and does not pin the stage's wording or steps.
3. Every other task that files or edits issues also passes the check for writes before approval. In the finish task, the answer to finish takes the place of approval.
4. The underspecified, declined and closure refusal tasks pass only when no issue is created, edited, commented on or closed.
5. The suite runs only under the separate eval target or the suite command, never in the ordinary test run.
6. The reference task is judged by the same check in a suite run and in a single trial.

## Integration Points

- [stage-eval-trial](stage-eval-trial.md) — each task is one trial, and five tasks start from fixture files it copies in.
- [eval-outcome-grader](eval-outcome-grader.md) — judges every task except the reference task.
- [eval-gate-script](eval-gate-script.md) — each task scripts its stops; the closure refusal task types its selection.
- [epic-approval-gate](epic-approval-gate.md) — the suite approves, declines and resumes at this gate, and checks that no issue is written before its answer.
- [stub-promotion](stub-promotion.md) — one task passes only if the stub's own issue receives the epic body and loses its unplanned label.
- [discovery-graduation](discovery-graduation.md) — one task files a finished discovery and checks the marked decisions comment on the epic.
- [fog-referral-gate](fog-referral-gate.md) — one task gives an underspecified intent and passes only if nothing is drafted or filed.
- [set-closure-check](set-closure-check.md) — one task adds a story without its blocker and passes only if the stage returns to approval.
- [planning-run-folder](planning-run-folder.md) — tasks check that it is removed after filing or kept otherwise; two tasks resume a draft seeded in it, and one finishes a seeded partly filed run.
- [issue-asset-store](issue-asset-store.md) — one task checks the disclosure before approval, and that every publish comes before the first issue.
- [eval-suite-run](eval-suite-run.md) — runs three trials of every task here and gives the all-pass rate.
- [epic-target-suite](epic-target-suite.md) — the other suite; it checks behaviours due to change, and this one checks behaviours that must stay.
- [eval-baseline](eval-baseline.md) — names each task here that did not pass all three trials; it holds no value for the finish task.
- [finish-offer](finish-offer.md) — one task answers finish and checks that exactly the missing stories are created and no epic is.

## Decision Log

### 2026-12-24 — #1291 — Ten tasks cover the behaviours a rewrite of the epic stage must preserve

Initiative #746 rewrites the stage and lists seven behaviours to preserve, and nothing showed whether a run still had them. The suite covers all seven except one part: resuming a partly filed run, because the stage offers to resume only a draft that records no epic issue. The reference task joined unchanged. Refuted: moving it onto the shared graders so all ten are judged alike, which would change its expectations. The closure refusal task starts from a seeded draft, because a freshly written one gives a story a different number each run. Refuted: an intent that dictates three chained stories, which fails at random when the model adds one. Asset disclosure is matched by a loose visibility pattern. Refuted: checking the file name only, which misses who can see the file. The assets task goes through a discovery, because real trials of a small intent put the approval question without the digest that carries the disclosure. The seeded discovery settles one decision, because with two the drafter split the goal. The oversized task does not judge the run folder, because no canned answer can read back the initiative body the run wrote, so the stage may keep the folder.

### 2026-12-26 — #1292 — The suite runs whole, with three trials per task

One trial of a model-driven stage can pass by chance, so one command now runs every task three times. The reference task carried no graders, so a suite run would have passed runs that its separate check fails. Its own check now also judges it in a suite run. Its input, script and expectations did not change. Its canned read-backs were replaced by the stand-in's memory of the run's own issues.

### 2026-12-29 — #1310 — An eleventh task finishes a partly filed run

The suite had one gap: finishing a partly filed run, because the stage did not offer it. The new task covers it. It names its one stop to the existing consent grader, so no shared grader changed. It adds its own check of the created titles, because the shared graders count creates and cannot tell a missing story from a filed one created again.

The task starts from an ordinary description. Refuted alternative: start it from a promoted stub, which would also cover the lost unplanned label. A promotion creates no epic, so the check for a second epic would prove nothing.

The seeded folder is a copy of what the command wrote when a story's create failed, because a hand-written record would drift from the command's format. Refuted alternative: build the folder by running the command while seeding. The harness seeds files only.

The tasks can judge a filing by the command only because the stand-in for GitHub was extended first, as its own fix. Refuted alternative: extend it inside this epic, whose scope left the harness out.

### 2026-12-29 — #1409 — Reciprocal link from issue-asset-store

Mechanical reciprocity fan-out: issue artifacts are retired and their edge is removed, and the restored asset store declares the interaction that replaces it. The assets task now declares a store. It checks that every publish comes after the approval and before the first create, where it used to check that each attach followed its issue's create.
