---
title: "Eval GitHub Fake"
aliases: ["fake gh", "canned GitHub table", "canned route", "GitHub call record", "unmatched call"]
touches: ["stage-eval-trial", "eval-gate-script"]
last_updated_by: "#1281"
status: active
verification: verified
---

# Eval GitHub Fake

During an eval trial, a stand-in GitHub command sits first on the path and answers every GitHub call from the task's canned table. It records each call and never contacts GitHub. Because every Nexus filing command runs the GitHub command by its bare name, the stand-in catches both the model's own calls and the calls the filing commands make.

## How It Works

The canned table is an ordered list of routes. A route matches a call by text or by pattern and gives one result or a sequence of results. Each issue create takes the next number from a canned sequence, and the task supplies a route for each later read of that number. The stand-in keeps no memory of what it created; the only thing it carries between calls is how far each sequence has been used. Each call goes into the trial's ordered record with its arguments, working directory, input and the content of any body file, read at the time of the call, because the stage deletes its run folder after filing. A call with no matching route exits with a failure that names it. The run continues, so the record shows what the stage did next, and the verdict fails. The ordinary test run also runs the real filing commands against the stand-in, with no model, to prove their calls reach it.

## Key Invariants

1. Every GitHub call in a trial is recorded in order, whichever process made it, and none reaches GitHub.
2. A later call about a created issue carries the number the create returned.
3. A call with no matching route fails the trial, and the result names the call.
4. A route whose sequence ran out no longer matches, so an extra create fails instead of repeating a number.

## Integration Points

- [stage-eval-trial](stage-eval-trial.md) — puts this stand-in first on the trial's path and adds its unmatched calls to the verdict.
- [eval-gate-script](eval-gate-script.md) — GitHub calls and gate answers share one ordered record, so a grader sees which answers preceded each call.

## Decision Log

### 2026-12-20 — #1281 — A stand-in with no memory, answering only from canned routes

A program named like the GitHub command, first on the path, is the only point that reaches both the model's calls and the calls Nexus commands start. Reading body files at call time keeps what was sent after the stage deletes its run folder. Proving the filing commands' calls without a model costs nothing and leaves the paid trial to prove only the stage. Refuted: a stand-in that remembers the issues it created and answers later reads from that memory, which needs far fewer canned answers but is a second GitHub implementation whose mistakes would look like stage failures.
