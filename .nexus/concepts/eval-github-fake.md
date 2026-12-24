---
title: "Eval GitHub Fake"
aliases: ["fake gh", "canned GitHub table", "canned route", "GitHub call record", "unmatched call"]
touches: ["stage-eval-trial", "eval-gate-script", "eval-outcome-grader"]
last_updated_by: "#1291"
status: active
verification: verified
---

# Eval GitHub Fake

During an eval trial, a stand-in GitHub command sits first on the path and answers every GitHub call from the task's canned table. It records each call and never contacts GitHub. Because every Nexus filing command runs the GitHub command by its bare name, the stand-in catches both the model's own calls and the calls the filing commands make.

## How It Works

The canned table is an ordered list of routes. A route matches a call by text or by pattern and gives one result or a sequence of results. Each issue create takes the next number from a canned sequence, and the task supplies a route for each later read of that number. Shared canned answers give each issue number its own identity, so a sub-issue link shows which issue became the child of which. The stand-in keeps no memory of what it created; the only thing it carries between calls is how far each sequence has been used. Each call goes into the trial's ordered record with its arguments, working directory, input, the answer it was given and the content of any body file, read at the time of the call, because the stage deletes its run folder after filing. A call with no matching route exits with a failure that names it. The run continues, so the record shows what the stage did next, and the verdict fails. The ordinary test run also runs the real filing commands against the stand-in, with no model, to prove their calls reach it.

## Key Invariants

1. Every GitHub call in a trial is recorded in order, whichever process made it, and none reaches GitHub.
2. A later call about a created issue carries the number the create returned.
3. A call with no matching route fails the trial, and the result names the call.
4. A route whose sequence ran out no longer matches, so an extra create fails instead of repeating a number.

## Integration Points

- [stage-eval-trial](stage-eval-trial.md) — puts this stand-in first on the trial's path and adds its unmatched calls to the verdict.
- [eval-gate-script](eval-gate-script.md) — GitHub calls and gate answers share one ordered record, so a grader sees which answers preceded each call.
- [eval-outcome-grader](eval-outcome-grader.md) — reads issue kinds, numbers, parents and bodies from the calls and answers recorded here.

## Decision Log

### 2026-12-20 — #1281 — A stand-in with no memory, answering only from canned routes

A program named like the GitHub command, first on the path, is the only point that reaches both the model's calls and the calls Nexus commands start. Reading body files at call time keeps what was sent after the stage deletes its run folder. Proving the filing commands' calls without a model costs nothing and leaves the paid trial to prove only the stage. Refuted: a stand-in that remembers the issues it created and answers later reads from that memory, which needs far fewer canned answers but is a second GitHub implementation whose mistakes would look like stage failures.

### 2026-12-24 — #1291 — Each recorded call holds the answer it was given

A grader needs an issue's number and its parent as the stage was told them, so each recorded call now holds the status and output it was answered with, and each canned issue number has its own identity. Refuted: deriving numbers from the order of creates and the task's canned list. The shared canned answers also cover the reads the stage makes to verify what it filed, because real trials made those reads and an unanswered read fails the trial. Refuted: a stand-in that remembers what was created, which rebuilds part of GitHub.
