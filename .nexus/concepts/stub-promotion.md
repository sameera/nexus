---
title: "Stub Promotion"
aliases: ["stub promotion", "promote a stub", "plan a stub in place", "stub successors", "oversized stub"]
touches: ["backlog-stub", "epic-approval-gate", "epic-issue-filing", "initiative", "initiative-context", "epic-regression-suite", "filing-repeat", "finish-offer", "right-size-gate"]
last_updated_by: "#1285"
status: active
verification: verified
---

# Stub Promotion

Stub promotion plans an epic stub on the same issue it was filed under. Planning fills in that issue, files its story children beneath it, and clears the unplanned label. Nothing is created and nothing is closed, so the number the scope was deferred under is the number it ships under.

## How It Works

The lead promotes a stub by running the epic stage on its issue number. The stage sizes the stub from an outline of its stories, like any run, so the lead can meet the right-size question before drafting. The stub then re-enters the approval gate like any other intent. On approval, the single-issue filing path edits the stub in place and clears its unplanned label.

A stub that proves larger than one epic is not planned. It is closed as not planned, and its closing names the successor stubs filed in its place.

A stub that sits under an initiative also reads the initiative's kept context into the planning run, as part of what the lead asked for, within the stub's own goal. Work that context assigns to a sibling stub goes under Out of Scope. Promotion never detaches the stub, moves it, or edits the initiative, so the planned epic stays a child of that initiative. Its stories and its decision record are filed under the epic, as for any epic. When that stub proves larger than one epic, its successors are filed as children of the same initiative. No new objective is proposed for them, and the initiative's body is not edited.

## Key Invariants

1. Promotion populates the same issue and clears the label. It never creates a second issue and never closes the stub.
2. A stub too large for one epic is closed as not planned naming its successors, never as completed.
3. Promoting a stub under an initiative also reads the initiative's kept context into the planning run, and never detaches the stub, moves it, or edits the initiative.
4. The successors of a split stub under an initiative become children of that same initiative, and no objective is proposed for them.

## Integration Points

- [backlog-stub](backlog-stub.md) — the unplanned epic this stage plans, whose number survives promotion.
- [epic-approval-gate](epic-approval-gate.md) — the gate a promoted stub re-enters.
- [epic-issue-filing](epic-issue-filing.md) — the single-issue path that edits the stub in place and clears its unplanned label.
- [initiative](initiative.md) — the parent a promoted stub keeps, and the parent its successors join.
- [initiative-context](initiative-context.md) — the parent's kept context, read into the planning run and bounded by the stub's own goal.
- [epic-regression-suite](epic-regression-suite.md) — one task promotes a stub and checks that its own issue is planned and no epic is created.
- [filing-repeat](filing-repeat.md) — takes over a stub's issue after an interrupted promotion only when it holds the prepared epic body.
- [finish-offer](finish-offer.md) — offers to finish an interrupted promotion before the stub's missing unplanned label is judged.
- [right-size-gate](right-size-gate.md) — sizes a promoted stub from its outline. Under an initiative, it proposes no objective for the successors.

## Decision Log

### 2026-10-10 — #705 — split from backlog-stub, and successors join the stub's initiative

This page was split from backlog-stub when that page passed the word cap. It holds how a stub is planned in place and how a stub too large for one epic is closed. Work on promotion loads this page, and work on filing or deferring stubs loads backlog-stub. The epic that forced the split also added one rule here. When a promoted stub under an initiative proves larger than one epic, its successors join the same initiative, because they serve the objective the original served. Filing them flat would remove them from the only place a lead looks for the set. A second initiative would split one objective across two parents. Refuted alternative: file the successors flat and leave the initiative alone. This keeps the initiative's children and its body consistent. It lost because the successors disappear from the grouping.

### 2026-11-09 — #850 — Promotion under an initiative reads the initiative's kept context

This reverses the rule that promotion under an initiative takes the same steps as any other promotion. A stub planned weeks after its session used to be planned from its short body alone, so decisions the session had made were made again or made differently. Promotion now reads the initiative's body and kept context into the run's source text, so a settled decision can be cited as asked. Scope stays bounded by the stub's own goal, because the gate files an asked story by default. Without that bound, a plan covering the whole initiative would let one stub claim a sibling's work, and that work would be filed twice. The reading list is still built from the stub alone, because a whole-initiative plan would crowd out the seven pages this stub needs. Refuted alternative: pass the context to the drafting model as background only, outside the source text, so nothing drawn from it could be cited as asked. That kept a single promotion path, and lost because the epic wanted settled decisions to land as asked items.

### 2026-12-24 — #1291 — Reciprocal link from epic-regression-suite

Mechanical reciprocity fan-out. One regression task promotes a stub and passes only if the stub's own issue receives the epic body, loses its unplanned label, and no epic is created. Nothing about this page's own behaviour changed.

### 2026-12-28 — #1309 — Reciprocal link from filing-repeat

Mechanical reciprocity fan-out. The filing-repeat page names this page because it takes over a stub's issue after an interrupted promotion only when it holds the prepared epic body. Nothing this page already states has changed.

### 2026-12-29 — #1310 — Reciprocal link from finish-offer

Mechanical reciprocity fan-out. The finish-offer page names this page because a stub that a partly filed run already promoted gets the offer to finish, not a refusal as already planned. Nothing this page already states has changed.

### 2026-12-31 — #1285 — A promoted stub is sized like any run

Promotion used to skip the sizing step, because the stub was sized when it was split off. That estimate was made without sized stories, so it cannot stand in for the rollup of an outline. The accepted cost is that a promoted stub can now meet the right-size question before drafting. What happens to an oversized stub and its successors is unchanged.
