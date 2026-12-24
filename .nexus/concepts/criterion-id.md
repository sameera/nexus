---
title: "Criterion ID"
aliases: ["stable criterion ID", "acceptance criterion ID", "AC ID", "qualified criterion reference", "removed criterion line", "criterion position fallback"]
touches: ["epic-approval-gate", "derived-filing-body", "decision-record", "conformance-gate", "issue-sourced-planning", "criterion-evidence", "departure-quote"]
last_updated_by: "#1352"
status: active
verification: verified
---

# Criterion ID

Every acceptance criterion on a story filed by the epic stage carries an ID, such as AC2, written at the start of its text on the story issue. The ID never changes when the criterion is reworded, and a removed criterion keeps its line, so its number is never reused. Outside its story a criterion is cited with the story's issue number in front, such as 1169:AC2, and analyze verdicts name criteria by that ID rather than by their place in the list.

## How It Works

The epic stage numbers each story's criteria AC1 to ACn in list order when it derives the filing text, after the lead's cuts. The approval digest shows no IDs. Filing stops before any issue is created if a story has a criterion without an ID or two criteria sharing one. The ID lives only in the criterion's visible text, so a rebuilt epic reads it back with no extra work.

A decision record that amends a story states the new wording, and the record stage checks it. A reword keeps its ID. An addition takes a number above every number the story issue carries. A removal becomes a struck-out line with no checkbox that keeps its ID.

Analyze names a criterion by its ID. In a story that carries IDs, a criterion without one is named by its position among the live criteria and listed as a check by hand. A story filed before this change keeps positional names. The verdict step refuses a verdict that cites a criterion with an ID by its position, and reports an ID that names no live criterion. It also refuses a departure that names, as asking for it, anything but a live criterion of a covered story.

## Key Invariants

1. Within one story, no two criteria share an ID.
2. A criterion keeps its ID through every amendment of its text.
3. A number once used in a story is never given to another criterion, including after removal.
4. No stage changes a filed story's text to add an ID.
5. A struck-out removed line is never judged, counted or given a position.
6. In a story that carries IDs, AC followed by a number always means an ID, never a position.
7. An epic whose stories carry no IDs resolves and is analyzed exactly as before.

## Integration Points

- [epic-approval-gate](epic-approval-gate.md) — files each story with its IDs already in place, so no story body changes after approval.
- [derived-filing-body](derived-filing-body.md) — the derive step numbers the criteria, and the filing check refuses a story with a missing or duplicate ID.
- [decision-record](decision-record.md) — states the amendment wording that keeps, adds or strikes out IDs, and its amendment check reports a breach.
- [conformance-gate](conformance-gate.md) — names every criterion by its ID, and the verdict step refuses a positional or unknown citation.
- [issue-sourced-planning](issue-sourced-planning.md) — the resolver reads the ID as part of the criterion's text, unchanged.
- [criterion-evidence](criterion-evidence.md) — guarantees cite criteria by qualified ID, and a criterion with an ID that no guarantee cites is a coverage gap.
- [departure-quote](departure-quote.md) — names the criterion that asked for a departure by this ID and quotes its text.

## Decision Log

### 2026-12-13 — #1095 — Criteria get stable IDs kept in their visible text

Analyze named a criterion by its position, so an amendment that moved a criterion made every earlier verdict point at a different criterion or at none. Each criterion now carries an AC number, local to its story, written in its visible text. The epic stage assigns the numbers in its deterministic derive step after the lead's cuts, so no model counts IDs and no story body changes after approval. The ID needs no issue number, so it exists before the story issue does. A removed criterion stays as a struck-out line, so removing the highest number and then adding a criterion cannot reuse that number and silently redirect old verdicts. The verdict step, not only the analyze instructions, checks each citation, so one wrong name from the model cannot split a criterion's history. In a story that carries IDs, a criterion without one is named by position on its own, so one hand-added criterion does not turn the whole story back to positions. Refuted alternative: a hidden map from criterion to ID in a machine block on each story issue. It lost because a hand edit that moves or rewrites a criterion silently breaks the map.

### 2026-12-14 — #1096 — Reciprocal link from criterion-evidence

A guarantee in a decision record now cites the criteria it serves by their qualified IDs, so a reader of this page learns what those citations feed.

### 2026-12-24 — #1352 — A departure names the criterion that asked for it by its ID

A departure can now name the criterion that asked for it, and the verdict quotes that criterion's text. The verdict step refuses the name when it is not one live criterion of a story the pull request covers, because only a covered story can have asked for what the pull request does.
