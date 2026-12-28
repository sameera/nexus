---
title: "Eval GitHub Fake"
aliases: ["fake gh", "canned GitHub table", "canned route", "GitHub call record", "unmatched call"]
touches: ["stage-eval-trial", "eval-gate-script", "eval-outcome-grader", "eval-trial-verdict", "story-quality-grade"]
last_updated_by: "#1400"
status: active
verification: verified
---

# Eval GitHub Fake

During an eval trial, a stand-in GitHub command sits first on the path and answers every GitHub call from the task's canned table and from what the run itself wrote. It records each call and never contacts GitHub. Because every Nexus filing command runs the GitHub command by its bare name, the stand-in catches both the model's own calls and the calls the filing commands make.

## How It Works

The canned table is an ordered list of routes. A route matches a call by text or by pattern and gives one result or a sequence of results. Each issue create takes the next number from a canned sequence, and each number has its own identity, so a sub-issue link shows which issue became the child of which. The stand-in remembers what the run writes to each issue, and a later read shows it. The canned table answers for issues the run never wrote. Each call goes into the trial's ordered record with its arguments, working directory, input, the answer it was given and the content of any body file, read at the time of the call, because the stage deletes its run folder after filing. A call with no answer exits with a failure that names it. The run continues, so the record shows what the stage did next, and the verdict fails. The ordinary test run also runs the real filing commands against the stand-in, with no model, to prove their calls reach it.

## Key Invariants

1. Every GitHub call in a trial is recorded in order, whichever process made it, and none reaches GitHub.
2. A later call about a created issue carries the number the create returned.
3. A call that neither the canned table nor the remembered issues can answer fails the trial, and the result names the call.
4. A route whose sequence ran out no longer matches, so an extra create fails instead of repeating a number.
5. A read of an issue the run wrote is never answered from the canned table. A field or filter the stand-in does not know fails the trial instead.

## Integration Points

- [stage-eval-trial](stage-eval-trial.md) — puts this stand-in first on the trial's path and adds its unmatched calls to the verdict.
- [eval-gate-script](eval-gate-script.md) — GitHub calls and gate answers share one ordered record, so a grader sees which answers preceded each call.
- [eval-outcome-grader](eval-outcome-grader.md) — reads issue kinds, numbers, parents and bodies from the calls and answers recorded here.
- [eval-trial-verdict](eval-trial-verdict.md) — an unanswered call is a failure of the trial, not an error.
- [story-quality-grade](story-quality-grade.md) — the filed story bodies it grades come from the calls recorded here.

## Decision Log

### 2026-12-20 — #1281 — A stand-in with no memory, answering only from canned routes

A program named like the GitHub command, first on the path, is the only point that reaches both the model's calls and the calls Nexus commands start. Reading body files at call time keeps what was sent after the stage deletes its run folder. Proving the filing commands' calls without a model costs nothing and leaves the paid trial to prove only the stage. Refuted: a stand-in that remembers the issues it created and answers later reads from that memory, which needs far fewer canned answers but is a second GitHub implementation whose mistakes would look like stage failures.

### 2026-12-24 — #1291 — Each recorded call holds the answer it was given

A grader needs an issue's number and its parent as the stage was told them, so each recorded call now holds the status and output it was answered with, and each canned issue number has its own identity. Refuted: deriving numbers from the order of creates and the task's canned list. The shared canned answers also cover the reads the stage makes to verify what it filed, because real trials made those reads and an unanswered read fails the trial. Refuted: a stand-in that remembers what was created, which rebuilds part of GitHub.

### 2026-12-26 — #1292 — The stand-in remembers the issues a run wrote

This reverses the first entry on this page, which chose a stand-in with no memory (D7 of decision record #1339). Sonnet 5.6 reads issues back after filing them, and a fixed answer made a correct run look unconfirmed. So a read now shows what the run's own writes made of an issue. The risk named then still stands: a mistake in the memory can look like a stage failure. To limit it, a read the memory does not understand fails by name and never falls back to the canned table, whose answer could be stale. Refuted: more canned read-backs per task, which cannot hold a body the stage words freshly on every run.

### 2026-12-28 — #1400 — The stand-in answers the reads the filing command makes

The stand-in had no answer for some reads the filing command makes, so no eval task that files an epic through the command could pass. That blocked the stories of #1310. It now answers an issue's type, output printed as JSON and the plain comments view of an issue the run wrote. Where a write may have set a type, the read still has no answer, because claiming there is none could be wrong. The ordinary test run now also runs the whole filing command against the stand-in.
