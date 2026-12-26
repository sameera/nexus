---
title: "Eval Cost Counts"
aliases: ["trial tokens", "trial turns", "files read list", "cost record", "uncertain read"]
touches: ["stage-eval-trial", "eval-baseline"]
last_updated_by: "#1292"
status: active
verification: verified
---

# Eval Cost Counts

Each eval trial records what the stage cost: its tokens, its turns and the files it read. The counts come from the trial's kept transcript.

## How It Works

The token count is the run's own final total over every model it used, agents included. It adds fresh input, output, cache writes and cache reads, so it measures text processed and not money. Turns are the model responses in the stage's own conversation. Responses of the agents it started are counted beside them.

The files read list keeps the order of first reading. It holds the stage file, each skill and agent loaded, each file opened, and each file a recognised shell command printed. A file is named by its place in the component tree or the scratch repository, and the run folder gets a fixed name.

Shell commands are read by a small set of rules, not by a full shell parser. When a name still holds a variable or a wildcard, or the print may have failed unseen, the entry is marked uncertain. One file can then appear under two names. An unusual printing command is missed.

## Key Invariants

1. A count that cannot be read is reported as not available, never as zero.
2. The model grader's tokens are never part of a trial's count.
3. Text read by the agents the stage started is included in the tokens and the files read.
4. An uncertain entry is marked, never listed as certain and never dropped.

## Integration Points

- [stage-eval-trial](stage-eval-trial.md) — the transcript of each trial is the only source of these counts.
- [eval-baseline](eval-baseline.md) — keeps the counts of every trial and compares certain and uncertain files apart.

## Decision Log

### 2026-12-26 — #1292 — Counts cover the whole run, and files read includes loaded instructions

The rewrite of the epic stage aims to make it cheaper, and nothing measured its cost. The simpler usage figure covers the main conversation only and misses the agents. Refuted: counting only fresh input and output, which depends on whether an earlier trial had filled the cache. The stage file and skills load without a read call, so listing read calls alone would hide the file the rewrite wants smaller. Refuted: that simpler list, and a full shell parser, which still cannot know a value the transcript does not show. The record promised that one file has the same name in every trial. The lead accepted a departure from that for wildcards and variables, because those entries are marked uncertain and compared apart.
