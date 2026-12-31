---
title: "Decision Record Review"
aliases: ["decision-review skill", "record review", "review a decision record", "drift and over-specification check", "one choice per message", "review comment on the record"]
touches: ["decision-record", "record-revision", "epic-feature-rule", "backlog-stub"]
last_updated_by: "#1430"
status: active
verification: verified
---

# Decision Record Review

The decision-review skill lets the lead review an epic's decision record before approving it. The epic, its stories, their acceptance criteria and the lead's own decisions are the authority, and the record must follow them. The skill finds where the record departs from them, puts each open choice to the lead one at a time, and turns the answers into issue changes and a request to revise the record.

## How It Works

The lead gives the epic's number or the record's number. One command does the fixed start in code. It checks the argument, finds the epic and the record from either number, and refuses an epic with no record, a story's number and a withdrawn record. It compares the record's author with the signed-in account, and it writes the record, the comments, the parent initiative, the other epics and every issue the record cites to a working folder. The command judges nothing. The model reads every source in full.

The model checks the record item by item. It looks for drift, over-specification, guarantees with no acceptance criterion, and work assigned that nobody decided. It also looks for capabilities no user can reach and choices the lead never saw. It verifies each finding against its source before raising it. It walks the open choices with the lead, one per message, in plain prose, with a concrete case, options and a recommendation.

The outcome is drafted issues first and shown at one draft gate. After approval, the issue changes are made and read back. Then the review comment is posted, or, when the lead wrote the record, the revise run is named.

## Key Invariants

1. Nothing is written to GitHub before the lead approves the draft.
2. The record's body is never edited, and the record is never reopened or closed.
3. A finding that cannot be verified against its source is dropped or asked as a question, never asserted.
4. Each open choice is asked alone, in prose, never through a fixed choice list.
5. The issue changes are made and read back before the comment that refers to them is posted.
6. The skill starts only when the lead invokes it, because it writes to GitHub.
7. New epics are filed only through the filing commands. Where features are issues, each names an existing feature or is not filed.

## Integration Points

- [decision-record](decision-record.md) — reviews a record before its approval and asks its author to revise it, without changing the record itself.
- [record-revision](record-revision.md) — names the revise run as the outcome when the lead wrote the record.
- [epic-feature-rule](epic-feature-rule.md) — the refusal that covers every epic this review files.
- [backlog-stub](backlog-stub.md) — files a new unplanned epic as a stub, through the shared batch path.

## Decision Log

### 2026-12-18 — #1237 — A lead-run review of a decision record, with its fixed start in code

A record can bring back what the lead turned down, add mechanism no criterion asks for, or settle a product choice the lead never saw. This skill catches all three before approval by checking the record against the epic, its stories and the lead's decisions. Every finding is verified against its source first. Open choices go to the lead one per message, in prose, because an answer often reshapes an option and a fixed choice list cannot take that. The issues change first, so the record is revised to match issues that already say the new thing.

The fixed start runs as one command. That command replaces about six setup commands and ten to thirty separate issue reads on each run. It summarises nothing, so the model's analysis reads the same sources it read before. A closed sibling's comments, mostly close records, go to a separate file and are read only when a finding depends on that sibling. In one live run they made the initiative file 66 KB. The command finds an epic from a record's number by the empty epic the resolver returns, because the resolver does not fail on a record's number. The skill starts only when the lead types it, because it writes to GitHub.

Refuted alternatives: splitting the instructions into reference files that load on demand, because almost every part is needed on every run that reaches the gate, so a split adds a file read and saves nothing; and renaming the skill to the plain hyphen form, which would break the command the lead types.

### 2026-12-31 — #1430 — New epics go through the filing commands

The review created epics directly, so nothing refused one that named no feature. The draft gate now shows each new epic's feature, which starts as the reviewed epic's and can be changed. When no existing feature fits, the review files nothing for that item and sends the lead to epic planning. Refuted alternative: keep direct creation and tell the stage to add the feature. It needs fewer steps, but nothing would refuse when the instruction is missed.
