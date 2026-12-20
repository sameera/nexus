---
title: "Answer-Recording Run"
aliases: ["answer-recording run", "judge in full"]
touches: ["pr-verdict-answers", "guarantee-evidence", "criterion-evidence", "test-weakening-review"]
last_updated_by: "#1272"
status: active
verification: verified
---

# Answer-Recording Run

An analyze run on a pull request that already has a verdict records the engineers' answers. It judges code again only where the change since the last verdict requires it.

## How It Works

The answer-recording run reads no code when the head, the record and the story set are unchanged. On a moved head it judges again only the answered departures and what the changed files affect. It compares each head's own change, so a trunk merge or a rebase changes nothing by itself. On an unchanged head it never runs the weakening review; when the earlier verdict has none, it records that review as skipped. A revised record, a changed story set, a changed epic-level state, or an earlier verdict with no results makes it judge in full and say why.

## Key Invariants

1. With the head, the record and the story set unchanged, the run reads no code.
2. A trunk merge or a rebase alone never makes the run judge again. The one exception is a weakening review that is missing or recorded as skipped: it runs on the next moved head, because it is a first review, not a second judgment.
3. A revised record, a changed story set, a changed epic-level state, or an earlier verdict with no results makes it judge in full, and it says why.
4. An unattended implement run never posts an answer, and it stops when a fix round adds or changes one.

## Integration Points

- [pr-verdict-answers](pr-verdict-answers.md) — the item IDs and answer lines this run reads and records.
- [guarantee-evidence](guarantee-evidence.md) — on a moved head, the test results use only a test-run result for the new head; without one, no guarantee shows a test result.
- [criterion-evidence](criterion-evidence.md) — this run computes the criterion guarantee lists and gaps again, on an unchanged head too.
- [test-weakening-review](test-weakening-review.md) — the review this run reruns on a moved head, or records as skipped on an unchanged one.

## Decision Log

### 2026-10-09 — #896 — Split from pr-verdict-answers
The verdict-answers page passed its own-content cap when a concept invariant became a way to identify a departure. How a later run records answers is separate from how items are numbered and answered, so each half loads on its own. The text moved without change, and the numbering and answer rules stay on the original. Refuted alternative: drop the unattended-run rule to fit, which would lose the rule that a fix round never answers its own departure.

### 2026-11-29 — #1087 — Reciprocal link from guarantee-evidence

Mechanical reciprocity fan-out. The new guarantee-evidence page touches this page, so this page mirrors the edge.

### 2026-12-14 — #1096 — Reciprocal link from criterion-evidence

An answer-recording run now computes the criterion marks and coverage gaps again, on an unchanged head as well as a moved one.

### 2026-12-20 — #1272 — A missing or skipped weakening review runs on the next moved head

Epic #1272 made the weakening review cover every changed test. An answer run on an unchanged head reads no code, so it cannot run that review. It records the review as skipped instead of being refused. The next run whose head moves then runs the review, even after a trunk merge alone, because it is a first review and not a second judgment. This narrows invariant 2, and links this page to the new test-weakening-review page. Refuted alternative: refuse an answer run on an unchanged head when the earlier verdict has no weakening review. That forces a full rerun only to record an answer.
