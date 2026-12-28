---
title: "Filing Repeat"
aliases: ["filing record", "resume a filing", "half-filed epic", "continue a stage run", "interrupted promotion", "approved text fixed at first write"]
touches: ["epic-draft-filing", "planning-run-folder", "derived-filing-body", "resumable-batch-filing", "stub-promotion", "applied-selection"]
last_updated_by: "#1309"
status: active
verification: verified
---

# Filing Repeat

A filing that stopped partway is finished by running the same command on the same run folder, also from a new process. The filing record in that folder holds the approved content and the finished steps. A run the epic stage left half filed by hand is continued too.

## How It Works

Until the first write, each call prepares the content from the draft again, so the lead can still correct it. From the first write on, the recorded bodies, story order and labels are what gets filed. When the first create fails and nothing exists, the content is released for correction.

An interrupted promotion is recognised by reading the stub's issue.

A draft that names its epic but has no filing record comes from the stage. Its stories are matched by exact title, against the stage's ledger or, without one, against the epic's children. A missing story is created only when every ledger entry matches a story or, without a ledger, when a complete read shows no child except the decision record. Otherwise no story is created and the result names the missing titles. The lead links the issue or corrects the title, and repeats.

Under its own filing record, the command reuses a child that carries a missing story's title and ignores other children.

## Key Invariants

1. After a stop between any two steps, a repeat creates no issue twice. Creating an issue and saving its number counts as one step.
2. After the first write, an edit to the draft or to the caller's file changes nothing that is filed.
3. Run state stays in the filing record. The draft receives only issue numbers, because its metadata is published on the epic.
4. A stub's issue is taken over after an interrupted promotion only when it holds the epic body this run prepared.
5. A story that may already exist is never created. An unmatched entry on the stage's ledger or a failed read of the epic's children holds the missing stories back.
6. A run the stage started files no deferral stub, because what it left out cannot be known.

## Integration Points

- [epic-draft-filing](epic-draft-filing.md) — the command whose stopped runs this page finishes.
- [planning-run-folder](planning-run-folder.md) — holds the filing record and the ledgers, which are all a repeat needs.
- [derived-filing-body](derived-filing-body.md) — the prepared bodies are fixed at the first write and not derived again.
- [resumable-batch-filing](resumable-batch-filing.md) — its ledgers tell a repeat which issues exist; the command seeds one from a run the stage started.
- [stub-promotion](stub-promotion.md) — recognises a promotion that happened before the epic's number was saved.
- [applied-selection](applied-selection.md) — the applied selection is part of the filing record, so a repeat does not apply it again.

## Decision Log

### 2026-12-28 — #1309 — Approved content is fixed at the first write, and a stage run is continued with care

A repeat that derived everything from the draft again could file text nobody approved, or skip the wrong story, because a batch reference depends on the story order. So the content is recorded and fixed. Refuted alternative: derive it again on each repeat, as the stage does.

For a run the stage left half filed, a missing ledger beside existing children usually means that every story was filed and one is not linked. Creating the missing title then would duplicate it, so the command creates none and names it. When it holds a story back it also records nothing, so the next call matches again after the lead's repair. Refuted alternative: record the match and keep a list of held stories to check again.

The rule is narrower under the command's own filing record. Holding back on any unknown child broke the guarantee that a repeat creates each missing issue once. Only an unmatched entry on the stage's ledger or a failed read still holds stories back there. Refuted alternative: hold back on every child the command did not file.

One small window stays open. If the process dies after the tracker accepts a create and before the number is saved, a repeat files that issue again.
