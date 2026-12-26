---
title: "Eval Gate Script"
aliases: ["gate script", "scripted gate answers", "gate record", "unexpected question", "scripted stop"]
touches: ["stage-eval-trial", "eval-github-fake", "epic-approval-gate", "eval-outcome-grader", "epic-regression-suite", "eval-trial-verdict", "epic-target-suite"]
last_updated_by: "#1292"
status: active
verification: verified
---

# Eval Gate Script

A gate script is an eval task's ordered list of the stops a stage is expected to make. During a trial, each question the stage asks is answered from the next entry, and a question the script does not expect ends the run before the stage can act on it.

## How It Works

One entry answers one stop, and a stop may hold several questions, as the intent-mode approval stop does. Each question is recognised by its option labels, because the stage keeps those fixed while the model rewrites the question text every run. A "recommended" mark on a label is ignored. A question with no fixed labels, such as a proposed feature name, is matched by a text pattern and its position in the stop. An entry may also state the exact options the gate must offer. The answer is given by option label, by position, or as typed text for a question the stage expects a typed answer to. A question can be marked optional, and the stage may then leave it out of the stop. Only the next unanswered entry can match. Every question goes into the trial's ordered record with its options and answer, before the answer returns, so the record shows which answers came before each GitHub call. Each entry also holds the epic drafts as they stood when the question was asked.

## Key Invariants

1. A question that does not match the next expected entry is refused, the run is interrupted at once, and the result names the question asked and the one expected.
2. A stop whose options differ from the options the script states fails the trial.
3. ~~An entry still unanswered when the stage ends fails the trial and is named.~~
4. The gate record lists every question asked, in order, including the one that failed the trial.
5. An entry that holds a required question and is still unanswered when the stage ends fails the trial and is named. An entry of only optional questions may stay unanswered.
6. A typed answer reaches the stage as the answer to the question it matched, and the gate record holds it.

## Integration Points

- [stage-eval-trial](stage-eval-trial.md) — the trial's one permission check passes every question to this script.
- [eval-github-fake](eval-github-fake.md) — gate answers and GitHub calls share one ordered record, so a grader sees which answers preceded each call.
- [epic-approval-gate](epic-approval-gate.md) — relies on the gate's fixed option labels; removing the approval answer must stop the trial with no issue created.
- [eval-outcome-grader](eval-outcome-grader.md) — measures writes before approval from the last answer of the stop a task names.
- [epic-regression-suite](epic-regression-suite.md) — its tasks script every stop; its closure refusal task uses a typed answer, and three tasks mark the feature question optional.
- [eval-trial-verdict](eval-trial-verdict.md) — a refused question fails the trial first, and what only follows from it is marked.
- [epic-target-suite](epic-target-suite.md) — its planning tasks read the drafts kept with each question; its approval task types one answer.

## Decision Log

### 2026-12-20 — #1281 — Questions are matched by option labels, in script order

The stage's interaction convention fixes option labels, while the question text changes each run. Interrupting on the first mismatch means a stop the script does not expect can never lead to filing. Gate answers and GitHub calls go to one append-only record, because separate files merged by timestamp could tie or skew and leave a grader guessing the order. Refuted: matching questions by their text, normalised or by pattern, which a reader recognises more easily but which must be so loose to survive rewording that it would also match the wrong gate.

### 2026-12-24 — #1291 — A script can type an answer and mark a question optional

Approving with changes needs story numbers, and a script that only picks options cannot give them. A real trial that picked only the approve-with-changes option showed the stage asking for no numbers and filing the ticked set, so the script types the choice and the number as one answer. Refuted: answering with an "Other" option chosen by position, which is not in the offered list the gate record reads and so cannot carry the numbers. Optional questions were not in decision record #1344; the lead accepted them as a departure on the pull request. The record assumed the stage asks the same questions every run, but real trials left the feature question out or folded it into another question. Refuted: requiring the feature question, which passes or fails by the model's behaviour that run. Only the feature question is marked optional, and an unexpected question still interrupts the run.

### 2026-12-26 — #1292 — Each question keeps a copy of the draft, and a recommended mark is ignored

The right-size task must show that no full draft existed when a question was asked. The stage can write a draft through the shell, so the order of its tool calls does not prove that. The gate now copies the drafts at every question. Refuted: reading the final draft in the kept folder, which cannot show an earlier state. The question tool tells the model to mark its preferred option as recommended, so the mark says nothing about the stage. Refuted: matching labels by prefix, which would also accept a reworded option.
