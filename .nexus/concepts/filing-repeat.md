---
title: "Filing Repeat"
aliases: ["filing record", "resume a filing", "half-filed epic", "continue a stage run", "interrupted promotion", "approved text fixed at first write"]
touches: ["epic-draft-filing", "planning-run-folder", "derived-filing-body", "resumable-batch-filing", "stub-promotion", "applied-selection", "issue-asset-store", "finish-offer", "epic-feature-rule"]
last_updated_by: "#1430"
status: active
verification: verified
---

# Filing Repeat

A filing that stopped partway is finished by running the same command on the same run folder, also from a new process. The filing record in that folder holds the approved content and the epic's number, and the ledgers hold the issue numbers. A run the epic stage left half filed by hand is continued too.

## How It Works

Until the first write, each call prepares the content from the draft again, so the lead can still correct it. From the first write on, the recorded bodies, story order and labels are what gets filed. When the first create fails and nothing exists, the content is released for correction.

An interrupted promotion is recognised by reading the stub's issue.

A draft that names its epic without a filing record in force comes from the older stage. A record that says nothing was written yet is then set aside. Its stories are matched by exact title, against the stage's ledger or, without one, against the epic's children. A missing story is created only when every ledger entry matches a story or, without a ledger, when a complete read shows no child except the decision record. Otherwise no story is created and the result names the missing titles. The lead links the issue or corrects the title, and repeats.

Under its own filing record, the command reuses a child that carries a missing story's title and ignores other children.

## Key Invariants

1. After a stop between any two of its own steps, a repeat creates no issue twice. Creating an issue and saving its number counts as one step.
2. After the first write, an edit to the draft or to the caller's file changes nothing that is filed.
3. Run state stays in the filing record. The draft receives only issue numbers, because its metadata is published on the epic.
4. A stub's issue is taken over after an interrupted promotion only when it holds the epic body this run prepared.
5. An unmatched entry on the stage's ledger or a failed read of the epic's children holds the missing stories back. Without a filing record in force, so does any child but the decision record when the stage's ledger is gone.
6. A stage run without a filing record in force files no deferral stub. A selection recorded earlier still names what was left out.

## Integration Points

- [epic-draft-filing](epic-draft-filing.md) — the command whose stopped runs this page finishes.
- [planning-run-folder](planning-run-folder.md) — holds the draft, the filing record and the ledgers, which are all a repeat needs.
- [derived-filing-body](derived-filing-body.md) — the prepared bodies are fixed at the first write and not derived again.
- [resumable-batch-filing](resumable-batch-filing.md) — its ledgers tell a repeat which issues exist; the command seeds one from a run the stage started.
- [stub-promotion](stub-promotion.md) — recognises a promotion that happened before the epic's number was saved.
- [applied-selection](applied-selection.md) — the applied selection is part of the filing record, so a repeat does not apply it again.
- [issue-asset-store](issue-asset-store.md) — what was published is recorded at once, and a repeat publishes only a file that is missing or was edited.
- [finish-offer](finish-offer.md) — finds the stopped run in a new session, asks the lead, and then repeats the command.
- [epic-feature-rule](epic-feature-rule.md) — an epic filed earlier with no feature is finished without its stub; one not yet filed is read from the draft again and refused.

## Decision Log

### 2026-12-28 — #1309 — Approved content is fixed at the first write, and a stage run is continued with care

A repeat that derived everything from the draft again could file text nobody approved, or skip the wrong story, because a batch reference depends on the story order. So the content is recorded and fixed. Refuted alternative: derive it again on each repeat, as the stage does.

The command records that it writes before it creates the epic. An epic beside a record that says nothing was written is therefore the stage's.

For a run the stage left half filed, a missing ledger beside existing children usually means that every story was filed and one is not linked. Creating the missing title then would duplicate it, so the command creates none and names it. When it holds a story back it also records nothing, so the next call matches again after the lead's repair. Refuted alternative: record the match and keep a list of held stories to check again.

The rule is narrower under the command's own filing record. Holding back on any unknown child broke the guarantee that a repeat creates each missing issue once. Only an unmatched entry on the stage's ledger or a failed read still holds stories back there. Refuted alternative: hold back on every child the command did not file.

Two small windows stay open. If the process dies after the tracker accepts a create and before the number is saved, a repeat files that issue again. If the stage's ledger is gone and every parent link of its batch failed, the epic shows no children, so its stories are filed again.

### 2026-12-29 — #1310 — The stage offers this repeat to the lead

The epic stage now files through the command, so a draft that names its epic without a filing record in force can only come from the stage as it was before. The page says so. In a new session the stage finds a stopped run and asks the lead whether to finish it. For an older run it first supplies the labels of the missing stories. The command's own rules did not change.

### 2026-12-29 — #1409 — A repeat reuses what was published

The filing record now keeps each published asset. A repeat uses it again only when the file's bytes, the store and the place in the store are the same. Refuted alternative: publish everything on each repeat. It lost because the store is never cleaned, so every copy would stay.

An issue that existed before anything was published may still hold a local path, for example after a run that release 1.63 left half filed. The command reads such an issue and replaces only the declared paths. Refuted alternative: leave these issues alone, which would keep the local path in them for good.

### 2026-12-31 — #1430 — Reciprocal link from epic-feature-rule

Mechanical reciprocity fan-out. An epic filed earlier with no feature is finished without its stub; one not yet filed is read from the draft again and refused. Nothing this page already states has changed.
