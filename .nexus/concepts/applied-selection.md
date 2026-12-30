---
title: "Applied Selection"
aliases: ["apply the selection", "selected numbers", "checklist numbers", "flipped lines", "selection applied once", "left-out stories"]
touches: ["epic-draft-filing", "filing-repeat", "addition-gate", "set-closure-check", "reading-list", "approved-set-filing"]
last_updated_by: "#1310"
status: active
verification: verified
---

# Applied Selection

The numbers a reviewer types name lines of the checklist as it was shown. The filing command checks the whole selection, then edits the draft once so that it holds only the filed set. After that edit the same number would name another line, so a selection is applied only once.

## How It Works

The command numbers the checklist exactly as the reviewer saw it, with the reading-list pages last. It refuses a selection that names an unknown line, leaves no story, leaves a story waiting on one outside the set, or keeps more than seven pages.

An accepted selection is recorded first, together with the draft as the reviewer read it. The draft is then replaced in one step. It loses every story, criterion, boundary and order row outside the set, and its smallest usable version line names exactly the filed stories.

The lead can still change the set before anything is filed. With the kept copy put back, new numbers are accepted; without new numbers the recorded selection is applied again. With the draft edited, a call without numbers applies the ticks it then has. An asked-for story deleted from it counts as left out and is deferred. A story whose unchanged text stands under a new title was only renamed. When that cannot be told, the story counts as left out and a warning names both titles. The epic stage never puts the kept copy back.

## Key Invariants

1. The filed set is the ticked set with exactly the named lines flipped. An empty selection files the ticked set, as long as none is recorded.
2. A refused selection changes neither the draft nor the tracker, and the result names the numbers and the reason.
3. Closure is read from the ordering block as drafted, before any line is removed.
4. The same selection given again is not applied again, unless the kept copy was put back. A different one is refused, unless nothing is filed and that copy was put back.
5. While nothing is filed, numbers are refused once a checklist line was edited after the selection was applied.
6. When the story set changed and the recorded complexity does not fit it, nothing is filed and the complexity is named for deriving again.

## Integration Points

- [epic-draft-filing](epic-draft-filing.md) — the command that applies the selection before it prepares any body.
- [filing-repeat](filing-repeat.md) — keeps the applied selection and the draft as the reviewer read it in the filing record.
- [addition-gate](addition-gate.md) — the numbered list whose typed selection this applies as code.
- [set-closure-check](set-closure-check.md) — the same closure rule, run over the selected set before the draft is edited.
- [reading-list](reading-list.md) — its pages are the last numbers on the checklist, and the limit of seven applies after the flip.
- [approved-set-filing](approved-set-filing.md) — the stage hands over the numbers as typed, returns to the checklist on a refusal, and takes none after an applied selection.

## Decision Log

### 2026-12-28 — #1309 — A selection belongs to the checklist the reviewer read, and is applied once

After the draft is edited, the same number names another line. So the selection is recorded with the draft as it was read, and a repeat of the same numbers is recognised. The accepted cost is that the same number typed for a second, shorter checklist is taken as a repeat. The result then says the selection was applied earlier and names the filed set. Refuted alternative: never edit the draft and compute the filed set on each call. The epic gate reads the draft, so it would judge stories that are not filed.

Edits to the complexity or a banner change no checklist line, so the stage can make them between two calls. Whether the selection was applied is told by comparing the draft with the recorded copy. Refuted alternative: a flag set after the edit, which a stop between the two would leave wrong.

A story missing from the edited draft counts as left out unless its text stands under a new title. Refuted alternative: compare titles only, which would file a deferral stub for a story that is being filed.

### 2026-12-29 — #1310 — The epic stage does not use the kept copy

The command accepts new numbers once the kept copy of the draft is put back. The epic stage does not offer that. A plain approval on the restored draft would apply the earlier numbers again, and edits the lead made by hand would be lost. A lead who wants another set after an applied selection edits the draft. The command's own rules did not change.
