---
title: "Implement Fix Round"
aliases: ["fix round", "fix agent", "fix round escalation", "implement escalation", "fix work list"]
touches: ["implement-fix-loop", "harness-model-selection", "test-weakening-review", "departure-quote"]
last_updated_by: "#1352"
status: active
verification: verified
---

# Implement Fix Round

In one fix round of the unattended implement command, a fix agent gets the open Critical and High items of the newest trusted verdict. The agent fixes and commits every item it can, and names each item that needs the lead as an escalation. The command pushes the fixes, and any escalation stops the run.

## How It Works

The planning model runs every fix round. The fix agent's instructions do not change when the story sessions built from a high-level design page. Each departure on the work list comes with its quoted rule and, when a criterion asked for it, that criterion. The agent reads what each item cites. It then reads every decision and guarantee of the record that governs the code its fixes will change, including the guarantees that preserve existing behaviour. It sorts the items. A fix that would contradict a record decision or guarantee, or would need the fixer to choose between designs, still stops the run, after the round's fixable items are pushed. It fixes each fixable item with the smallest change, and commits. Its final message ends with one line per escalation, giving the item and the reason. After a round with fixes and an escalation, the command runs its usual checks on the new commits, pushes them, and stops. It runs no test run on that head, and no verdict has judged it. The next run's first analyze does. A fix session that fails is never pushed, and its stop message also names any escalations.

## Key Invariants

1. A fix round sorts every item before it edits, after reading every record decision and guarantee that governs the code it changes. An item that would contradict the record, is architectural, or needs a choice between designs is an escalation and gets no change; the round still fixes and commits every other item, the command pushes those commits, and the run stops with each escalation's reason. A round with only escalations commits and pushes nothing.
2. The work list holds the open Critical and High items and no others.
3. The fix agent writes no decision stub for a choice between designs. The lead makes that choice.

## Integration Points

- [implement-fix-loop](implement-fix-loop.md) — the loop that gives each round its work list, pushes its commits and stops the run on an escalation.
- [harness-model-selection](harness-model-selection.md) — supplies the planning model each fix round runs on.
- [test-weakening-review](test-weakening-review.md) — its weakened-test findings are high, so a fix round's work list carries them.
- [departure-quote](departure-quote.md) — the rule and criterion text each departure on the work list comes with.

## Decision Log

### 2026-12-11 — #1151 — Split from implement-fix-loop

Epic #1151 rewrote the fix round's rules, and the implement-fix-loop page went over its word cap. What one fix round reads, sorts, fixes and escalates moved here, with the model it runs on. The epic changed two of those rules. First, the fix agent reads every record decision and guarantee that governs the code it changes, and an item that needs a choice between designs is an escalation. Before, the agent read only what an item cited. On one run an item was a conflict between two record decisions, the agent followed the suggested fix without reading the other decision, and the result was a departure. Refuted alternative: keep the citing-only reads and let analyze catch the departure in the next round. It is cheaper per round. It lost because the departure is then found one round late, after a wasted fix and a wasted analyze. Second, a round that finds an escalation still fixes, commits and pushes every fixable item. Before, any escalation meant the round changed nothing, and on one run a single escalation held back six fixable items. Refuted alternative: keep all-or-nothing rounds, so the lead never sees a half-fixed pull request. It lost because the fixable work does not depend on the escalation and is otherwise redone on the next run. The cost is that the pull request holds a pushed head that no verdict has judged. The push after an escalation is followed by no head wait and no test run, because the run stops there. Refuted alternative: run the test run on the pushed head before stopping.

### 2026-12-20 — #1272 — Reciprocal link from test-weakening-review

A weakened test or a change that weakens how the suite runs is now a high finding, so it lands on a fix round's work list. The fix round's own rules did not change.

### 2026-12-24 — #1352 — The work list quotes the rule and the criterion that asked for a departure

A departure that a criterion asked for no longer carries a fix. Without the two quotes, the fix agent could undo the departure and break the criterion without knowing it. The rules for sorting items into fixes and escalations did not change.
