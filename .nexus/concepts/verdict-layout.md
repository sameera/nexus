---
title: "Pull-Request Verdict Layout"
aliases: ["verdict layout", "verdict headline", "blocked headline", "clear to merge", "verdict sections", "collapsed detail", "verdict body"]
touches: ["conformance-gate", "pr-verdict-answers", "guarantee-evidence", "criterion-evidence", "departure-quote"]
last_updated_by: "#1352"
status: active
verification: verified
---

# Pull-Request Verdict Layout

The published verdict on a pull request has one fixed layout. The toolkit writes the whole body from one set of judgments, so the model writes no verdict text and the visible text cannot disagree with the machine blocks.

## How It Works

The first line says whether the pull request is blocked or clear to merge, followed by the open count per severity. Blocked means at least one open critical or high item exists.

Items appear in four sections, in this order: needs action, worth a look, already answered, and no longer found. Each open item shows its ID, severity and subject, then what is wrong, a link to its location, and how to resolve it. An open departure also says in its first line whether it breaks a rule, quotes that rule before what the code does, and then quotes the criterion that asked for it, when one did. The stories table shows counts only. Evidence per criterion and the run's details sit in sections that stay collapsed. An empty section is left out.

The verdict ends with two machine blocks, the receipt and then the judgments block. An open item judged in this run that lacks a required field stops publishing, and the refusal names the item and the missing field.

## Key Invariants

1. The headline says blocked exactly when an open critical or high item exists, and the review requests changes on that same condition.
2. The same judgments give byte-identical visible text on every run.
3. ~~An item carried unchanged from a verdict published before this layout shows only the fields it had, and no placeholder stands in for the rest.~~ No placeholder stands in for a field that an item carried from an earlier verdict lacks.
4. Text from the diff or from an answer cannot end a collapsed section, add a heading, change the headline, or repeat a verdict marker.
5. The receipt marker is still directly followed by its fence, with the judgments block after it, so earlier releases of `nexus close` read the verdict with the same result.
6. A run without a pull request keeps its terminal report and result line. Only the published body uses this layout.

## Integration Points

- [conformance-gate](conformance-gate.md) — the gate that publishes this layout, and whose blocked state the headline states.
- [pr-verdict-answers](pr-verdict-answers.md) — supplies the items, IDs and answer lines that each section shows.
- [guarantee-evidence](guarantee-evidence.md) — the test result each guarantee row shows, apart from the code verdict.
- [criterion-evidence](criterion-evidence.md) — the citing guarantees on each criterion's evidence row and the one line of coverage gaps under "Worth a look".
- [departure-quote](departure-quote.md) — the rule and criterion quotes an open departure shows, and the names that stop publishing.

## Decision Log

### 2026-10-18 — #923 — Split from conformance-gate: the toolkit writes the verdict body

The rule for how a published verdict is laid out grew past the gate page's cap, so it moved here. The model no longer writes the verdict's visible text. The toolkit renders the whole body from one set of judgments and the run's facts, so the same judgments give the same bytes on every run. The headline and the review event follow one rule, because the merge pre-check and close already block on open critical or high items. Before, the model worded the layout from a prose template and only the machine blocks were checked, so the layout drifted between runs. Refuted alternative: keep the layout on the gate page and drop still-true content to make room, which would lose content the gate still states.

### 2026-11-10 — #1018 — The verdict no longer ends with an epic-level table

On the pull request that completes an epic, the epic-level table repeated every guarantee already in the evidence section and every "epic-level check not run" finding already under needs action. The verdict ran long and split the review thread. The table is gone. Each success metric now sits in the collapsed evidence section as a row named "Success metric", with its result and evidence. A metric not moved, a broken cross-story guarantee and an epic-level check not run still appear above as items that block.

### 2026-11-29 — #1087 — Reciprocal link from guarantee-evidence

Mechanical reciprocity fan-out. The new guarantee-evidence page touches this page, so this page mirrors the edge.

### 2026-12-14 — #1096 — Reciprocal link from criterion-evidence

The verdict on a citing record now shows a mark on each cited criterion's evidence row and lists the uncited criteria on one line under "Worth a look". Neither enters the headline or any count.

### 2026-12-20 — #1272 — Guarantee rows show a test result, and criterion rows show their citing guarantees

Epic #1272 replaced each guarantee's tested, judged or failing mark with a plain test result: passed at the head, failed at the head, or nothing. A criterion's evidence row now lists the guarantees that cite it instead of a mark. The machine block keeps its old fields in forms earlier releases accept, and the new values go in new optional fields. Refuted alternative: write passed, failed or nothing into the old mark field. It keeps the block smaller, but every earlier release would refuse the verdict.

### 2026-12-24 — #1352 — An open departure shows its rule before what the code does

The lead had to open the concept page to learn which rule a departure broke. An open departure now says in its first line whether it breaks a rule or departs from a decision, then quotes the rule, then says what the code does. When a criterion asked for the change, the item quotes that criterion and shows the lead's choice in place of a fix, so a fix is no longer a required field there. A finding keeps its earlier form. A departure carried from an older verdict gets the new first line too, and gets a quote when its source is at hand, so the statement that it shows only the fields it had no longer holds. What is quoted and what is refused is on the new departure-quote page.
