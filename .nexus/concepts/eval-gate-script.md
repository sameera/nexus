---
title: "Eval Gate Script"
aliases: ["gate script", "scripted gate answers", "gate record", "unexpected question", "scripted stop"]
touches: ["stage-eval-trial", "eval-github-fake", "epic-approval-gate"]
last_updated_by: "#1281"
status: active
verification: verified
---

# Eval Gate Script

A gate script is an eval task's ordered list of the stops a stage is expected to make. During a trial, each question the stage asks is answered from the next entry, and a question the script does not expect ends the run before the stage can act on it.

## How It Works

One entry answers one stop, and a stop may hold several questions, as the intent-mode approval stop does. Each question is recognised by its option labels, because the stage keeps those fixed while the model rewrites the question text every run. A question with no fixed labels, such as a proposed feature name, is matched by a text pattern and its position in the stop. An entry may also state the exact options the gate must offer. The answer is given by option label or by position. Only the next unanswered entry can match. Every question goes into the trial's ordered record with its options and answer, before the answer returns, so the record shows which answers came before each GitHub call.

## Key Invariants

1. A question that does not match the next expected entry is refused, the run is interrupted at once, and the result names the question asked and the one expected.
2. A stop whose options differ from the options the script states fails the trial.
3. An entry still unanswered when the stage ends fails the trial and is named.
4. The gate record lists every question asked, in order, including the one that failed the trial.

## Integration Points

- [stage-eval-trial](stage-eval-trial.md) — the trial's one permission check passes every question to this script.
- [eval-github-fake](eval-github-fake.md) — gate answers and GitHub calls share one ordered record, so a grader sees which answers preceded each call.
- [epic-approval-gate](epic-approval-gate.md) — relies on the gate's fixed option labels; removing the approval answer must stop the trial with no issue created.

## Decision Log

### 2026-12-20 — #1281 — Questions are matched by option labels, in script order

The stage's interaction convention fixes option labels, while the question text changes each run. Interrupting on the first mismatch means a stop the script does not expect can never lead to filing. Gate answers and GitHub calls go to one append-only record, because separate files merged by timestamp could tie or skew and leave a grader guessing the order. Refuted: matching questions by their text, normalised or by pattern, which a reader recognises more easily but which must be so loose to survive rewording that it would also match the wrong gate.
