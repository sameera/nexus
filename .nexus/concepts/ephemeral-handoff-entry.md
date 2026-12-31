---
title: "Ephemeral Hand-Off Entry"
aliases: ["ephemeral entry", "hand-off entry", "same-sitting entry", "ephemeral area", "tmp-first close", "entry kind"]
touches: ["committed-queue", "distiller", "durable-close-record", "scratch-capture", "fix-lane", "intake-lane", "entry-slot-ownership", "saved-intake"]
last_updated_by: "#1430"
status: active
verification: verified
---

# Ephemeral Hand-Off Entry

An ephemeral hand-off entry is a version-ignored directory holding an epic file and a close record, none of them committed, for the very next drain. The fix and intake lanes write their entries here; close no longer does. It passes state from one command to the next in the same sitting, and nothing durable depends on it surviving.

## How It Works

A local conformance run still writes the epic and its receipt here, but a pair with no close record is never drained. An epic entry an earlier local close left here still drains. No throwaway commit or manual hand-off step is needed. Because nothing can commit the deletion of a version-ignored path, consumption is derived rather than marked: the entry is consumed exactly when the concept store at the fetched trunk carries that epic's provenance in a structured position. A consumed directory is then removed with no commit; an unconsumed one never is, so a distillation abandoned before merge stays rediscoverable. They stay out of drain-health accounting. A local directory says nothing about any other machine. What an entry is comes from the kind recorded in its own header, not from its location or what its directory name is. When the two disagree, the entry stops outright. The epic kind alone records nothing, so a missing kind under an epic-named directory reads as epic.

## Key Invariants

1. A directory in the ephemeral area is a drainable entry only when it carries a close record; an epic-only materialization is resolver scratch, never listed, warned about, or aged.
2. Nothing here is committed, linked from an issue, or described as committed on any surface.
3. Consumption is derived from the store at the fetched trunk carrying the epic's provenance in a structured position, matched on whole tokens — never a state or marker file.
4. An entry whose provenance is absent is unconsumed and is never auto-deleted, whatever its age.
5. Ephemeral entries never enter drain-health accounting.
6. The merge precondition is the recorded range head reaching the trunk, or resolving to a merged pull request; failing both, the not-merged gate fires unchanged.
7. A drain's committed removal targets the epic's per-user scratch, never an ephemeral location; the ephemeral directory itself is deleted without a commit, and an entry with no scratch home has no committed removal target at all.

## Integration Points

- [committed-queue](committed-queue.md) — the durable counterpart, used by the pull-request flow and old-contract epics.
- [distiller](distiller.md) — discovers and drains these entries and derives their consumption.
- [durable-close-record](durable-close-record.md) — the comment that makes discarding this copy safe.
- [scratch-capture](scratch-capture.md) — the committed directory the drain's removal is re-aimed at.
- [fix-lane](fix-lane.md) — the other writer into this area, whose entries carry no scratch home and so no committed removal target.
- [intake-lane](intake-lane.md) — the third writer into this area, whose entries also carry no scratch home and so no committed removal target.
- [entry-slot-ownership](entry-slot-ownership.md) — reads the recorded kind of whatever holds a number's slot here, and treats an unreadable entry as holding it.
- [saved-intake](saved-intake.md) — a neighbour in the same ignored area that is never drained; it is removed once the intake entry is written.

## Decision Log

### 2026-07-31 — #170 — Consumption is derived from the trunk store, not marked locally

Making the local hand-off entry version-ignored removes the throwaway commit, but it also removes the deletion that used to signal an entry was consumed — so consumption became a derived fact: an entry is consumed exactly when the concept store on the trunk carries its provenance. This generalizes the existing presence-means-unconsumed rule rather than abandoning it, and offers three properties nothing else does — the mark cannot exist before the merge that consumes the entry, because it is that merge; a distillation closed unmerged leaves the entry rediscoverable, so the never-delete-an-undrained-entry rule holds with no extra machinery; and no state file is introduced, which the drain forbids outright. Matching is restricted to structured provenance positions and whole tokens, so a stray prose mention cannot silently consume an undrained entry. Refuted alternative: write a marker into the entry, or delete it, when the distillation opens — local, offline, and trivially simple, but the mark would land before the merge that actually consumes the entry, so a distillation closed unmerged would silently lose a closed epic's rationale forever. Accepted consequence: a drain producing no concept deltas leaves no provenance and is re-offered on the next run, reported plainly.

### 2026-09-05 — #263 — The recorded kind decides what an entry is, not its directory name

The area gained a second kind of occupant when the fix lane began writing entries here, and discovery keys on the directory name while the bound on what a fix may write keys on the kind recorded in the header. Neither was named as winning. Every resolution other than stopping silently picks one of two contradictory claims about what the entry is, and picking the directory name would additionally let an entry drain as an epic while its own header says it is a fix — the exact case the bound exists to catch. The recorded kind is therefore authoritative and a disagreement is a named per-entry hard block. A fix entry also has no per-user scratch to delete, because it was never an epic, so the committed removal step has no target and reports none: an absent target here is the expected shape, not a warning.

### 2026-09-08 — #483 — Reciprocal link from intake-lane

Mechanical reciprocity fan-out: a third writer, the intake lane, now names this area as where it writes its two files, on the same terms the fix lane already does — the kind set the mismatch check closes against grows to three, but the check itself is unchanged.

### 2026-09-11 — #215 — Reciprocal link removed: close-entry-migration retired

Mechanical reciprocity fan-out: the member path that migrated these artifacts and the committed scratch as one epic is retired, so the edge is removed. Nothing about how an ephemeral entry is written, discovered or drained changed.

### 2026-09-12 — #515 — The epic kind records nothing, so its directory name answers for it

Reading an entry's kind from its own header leaves one kind unanswerable. An epic's materialization is written by the resolver, which records no kind at all, so a lookup that consulted only the header could never identify an epic, and the refusal that stops a lane from shadowing one would quietly stop firing. A missing kind under an epic-named directory therefore reads as epic, which is how the stages that already read these entries treat it. The rule itself is unchanged: every other kind states its own kind, and a stated kind that disagrees with its directory still stops the entry. An entry whose recorded reference cannot be read at all still holds its number rather than reading as absent, so a half-written entry is never written over. This reading closes a gap the design left open rather than reversing a decision the design made.

### 2026-09-27 — #814 — Close no longer writes here

A close without a pull request could never pass its own shipped-record check, so close now refuses without one, before it writes anything. Close therefore no longer leaves its epic and close record in this area; its entry is born at close and committed to the queue. The fix and intake lanes remain the writers of drainable entries here. An epic entry an earlier local close left here still drains, because discovery and consumption are unchanged.

### 2026-10-04 — #829 — A local conformance run writes no receipt here

Analyze run without a pull request now reports in the terminal and writes nothing, so no receipt lands in this area any more. The page said a local run still wrote one, and that sentence is corrected. The link to the conformance gate is removed, because writing that receipt here was the whole interaction. Nothing about discovery, consumption or the kind rule changed.

### 2026-12-31 — #1430 — Reciprocal link from saved-intake

Mechanical reciprocity fan-out. A neighbour in the same ignored area that is never drained; it is removed once the intake entry is written. Nothing this page already states has changed.
