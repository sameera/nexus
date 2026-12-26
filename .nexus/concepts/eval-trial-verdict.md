---
title: "Eval Trial Verdict"
aliases: ["trial error", "outside cause", "named check", "failure consequence", "refused question"]
touches: ["stage-eval-trial", "eval-gate-script", "eval-outcome-grader", "eval-github-fake", "eval-suite-run", "epic-target-suite"]
last_updated_by: "#1292"
status: active
verification: verified
---

# Eval Trial Verdict

An eval trial ends as a pass, a fail or an error. An error means the harness, the credential or the model service failed, so the run says nothing about the stage. Everything else that is not a pass is a fail.

## How It Works

The causes of an error are a closed list:

- The credential or billing was refused.
- A usage limit, an overload or a server error remained after the built-in retries.
- The model name was not found.
- Setting up the scratch repository failed.
- The run was lost with no result message.
- A grader could not run.
- The time limit was reached during a wait on the model service.

Some causes would hit every later trial too, and are marked so.

A question the gate script refuses decides the trial first, because the script ended the run. Reasons that exist only because of that ending stay in the result, marked as following from it. A task aimed at one changed behaviour may claim a refused question as its own failure, and the gate check then does not count it a second time.

The result lists every reason and names the model the trial ran on.

## Key Invariants

1. An error is neither a pass nor a fail.
2. An ending that is not on the list of causes, and is not a pass, is a fail.
3. Every failure reason names the check that raised it.
4. A reason that only follows from a refused question is kept and marked, never dropped.

## Integration Points

- [stage-eval-trial](stage-eval-trial.md) — supplies the finished run, its records and its time limit.
- [eval-gate-script](eval-gate-script.md) — refuses an unexpected question, which decides the verdict before anything else.
- [eval-outcome-grader](eval-outcome-grader.md) — adds each grader's reasons under the grader's check name.
- [eval-github-fake](eval-github-fake.md) — reports calls it could not answer, each of which fails the trial.
- [eval-suite-run](eval-suite-run.md) — runs error trials again on continue, and stops on a cause that would hit every later trial.
- [epic-target-suite](epic-target-suite.md) — each task names one changed-behaviour check, which may claim a refused question.

## Decision Log

### 2026-12-26 — #1292 — Three outcomes, with a closed list of error causes

Split from stage-eval-trial, which now covers how a trial is isolated and run. The verdict grew rules of its own. A lost credential in trial 30 must not read as twelve stage failures. A closed list prevents the opposite mistake: an unknown ending counts against the stage until someone classifies it. The cost is that a new kind of service failure reads as a stage failure until it is listed. Refuted: treating every ending without a clean result as an error, because a stage that hangs or stops early would leave the run incomplete instead of failing it. One refused question used to give three reasons, so reasons that follow from it are marked. Refuted: dropping them, because an unanswered stop must always be named.
