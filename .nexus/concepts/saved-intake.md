---
title: "Saved Intake"
aliases: ["repeat an intake", "resume an intake", "interrupted intake", "half-filed intake", "draft fingerprint"]
touches: ["intake-approval-gate", "intake-lane", "resumable-batch-filing", "ephemeral-handoff-entry"]
last_updated_by: "#1430"
status: active
verification: verified
---

# Saved Intake

Where features are issues, an approved intake is saved in the checkout before its first GitHub write. Running intake again on the same pull request finishes a run that stopped partway, and files nothing twice.

## How It Works

Intake takes the fingerprint of the pull request's body before it reads the body, and again at approval. When the two differ, it says so, drafts the record again and shows the gate again.

At approval it saves the close record, the commit range, the fingerprint, and each follow-up with a fixed reference and its feature. If a step then fails, the run stops, writes no entry and keeps the saved content.

A repeat compares the live fingerprint and range with the saved ones. When both match, nothing is drafted and the gate shows the saved content. When either differs, the record is drafted again from the live pull request. The list of follow-ups stays as saved in both cases, so one added to the pull request later is not picked up.

The saved content is removed once the entry is written. In a docs-tree repository nothing is saved.

## Key Invariants

1. Until the entry is written, a repeat in the same checkout files no feature issue and no follow-up a second time. A repeat from another checkout, or after a written entry was removed, files the follow-ups again.
2. No entry is written until every follow-up approved for filing has an issue number.
3. The entry carries the fingerprint its record was drafted from, never a newer one.
4. A follow-up already filed is locked; the others can still be changed at the gate.
5. Declining a repeat leaves the saved content as it is.
6. A failed related link, or a feature issue that could not be closed, is reported and does not stop the run.

## Integration Points

- [intake-approval-gate](intake-approval-gate.md) — shows the saved content at this gate on a repeat, with the filed lines locked.
- [intake-lane](intake-lane.md) — the lane whose approved content is kept until its entry is written.
- [resumable-batch-filing](resumable-batch-filing.md) — its ledgers, kept in the saved folder, record which follow-ups and features already have an issue.
- [ephemeral-handoff-entry](ephemeral-handoff-entry.md) — sits beside these entries in the ignored area, under a name the drain never reads as an entry.

## Decision Log

### 2026-12-31 — #1430 — An approved intake is saved, and a repeat finishes it

Before this, a repeat drafted the follow-ups again and numbered them by position, so one follow-up could be given another's issue. A feature issue can be found again on GitHub by its path, but a follow-up's issue cannot. The drain trusts the fingerprint to say that the reasoning came from the pull request as it stands. Taken first, the fingerprint can only be older than the text that was read, and an older one is caught at approval. The saved folder has a name the drain does not read as an entry. Refuted alternative: give each follow-up a hidden key and find it through the pull request's back-references. It would work from any checkout, but it needs new code to search and match.
