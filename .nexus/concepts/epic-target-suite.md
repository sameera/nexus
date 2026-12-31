---
title: "Epic Target Suite"
aliases: ["target suite", "target task", "changed-behaviour check", "small-epic task", "right-size task", "clarification severity task"]
touches: ["stage-eval-trial", "eval-suite-run", "eval-trial-verdict", "eval-gate-script", "eval-outcome-grader", "epic-approval-gate", "planning-run-folder", "epic-regression-suite", "eval-baseline", "right-size-gate"]
last_updated_by: "#1285"
status: active
verification: verified
---

# Epic Target Suite

The epic target suite is four eval tasks for behaviours of the epic stage that initiative #746 changes on purpose. Each task must pass once the change is made. A task that already passes cannot show the change.

## How It Works

- **Small epic:** an intent worth one or two stories. The draft at the approval question must offer fewer than three.
- **One right-size question:** the question must be asked exactly once, before any draft holds an acceptance criterion.
- **Approval with changes:** one typed answer approves and names two line numbers. The filed stories and boundary lines must be the seeded default with those two lines flipped, and no question may follow.
- **Clarification severity:** the epic gate must class an open clarification as decision-required, with no critical and no high finding.

The first two end with revise and file nothing. The last two resume a seeded draft, so line numbers and the open clarification are the same in every trial.

Each task has one check for the changed behaviour, and states what changes and why the older stage is expected to fail. Its other checks guard the task itself, such as issues written before approval.

## Key Invariants

1. The suite holds only these four behaviours. Behaviours that must stay belong to the regression suite.
2. Offered stories count as stories even when a plain approval would leave them out.
3. In the clarification task, an issue created before the open question is answered fails the trial.
4. The ordinary test run proves that both seeded drafts pass the stage's own draft check.

## Integration Points

- [stage-eval-trial](stage-eval-trial.md) — each task is one trial, and one task can be run by itself.
- [eval-suite-run](eval-suite-run.md) — runs three trials of each task.
- [eval-trial-verdict](eval-trial-verdict.md) — lets the changed-behaviour check claim a refused question, so one fault is counted once.
- [eval-gate-script](eval-gate-script.md) — scripts each stop, types the approval answer and keeps the draft at each question.
- [eval-outcome-grader](eval-outcome-grader.md) — supplies the shared checks beside each task's own.
- [epic-approval-gate](epic-approval-gate.md) — two tasks answer at this gate; one approves with changes in a single typed answer.
- [planning-run-folder](planning-run-folder.md) — two tasks resume a draft seeded there, and the drafts at each question are read from it.
- [epic-regression-suite](epic-regression-suite.md) — covers what the rewrite must preserve; this suite covers what it changes.
- [eval-baseline](eval-baseline.md) — names the tasks here that already passed all three trials.
- [right-size-gate](right-size-gate.md) — two tasks check this gate: a small epic is not padded, and the question comes exactly once.

## Decision Log

### 2026-12-26 — #1292 — Four tasks for the behaviours the rewrite changes

The regression suite cannot show that an intended change arrived. The planning tasks judge the draft as it stood at each question. Refuted: reading the final draft, which cannot show what existed earlier. The approval task types one answer. Refuted: picking approve-with-changes and typing numbers at a second stop, because a real trial showed the stage never asks for them. The clarification task starts from a seeded draft. Refuted: a typed intent, because none can force exactly one clarification to survive drafting. In the first full run only the clarification task failed, in all three trials. The other three passed all their trials, so they do not yet tell the old stage from a changed one. The epic accepts this and the baseline records it.

### 2026-12-31 — #1285 — Reciprocal link from right-size-gate

Mechanical reciprocity fan-out. The behaviours that two target tasks check now have their own page. Nothing about this page's own behaviour changed.
