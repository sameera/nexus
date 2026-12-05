---
title: "Discovery Graph"
aliases: ["discovery graph", "discovery drawing", "resume choice", "origin edge", "fog anchor"]
touches: ["pre-epic-discovery", "discovery-ruling"]
last_updated_by: "#1111"
status: active
verification: verified
---

# Discovery Graph

The discovery graph is one drawing of a whole discovery, built by a plain command from the committed discovery store. It shows every ticket once with its number, title and state, how decisions lead to one another, and where unresolved fog sits. At each resume the lead picks the next ticket by its number on the drawing, instead of the session picking one itself.

## How It Works

The command reads the discovery folder and writes one self-contained picture to a fixed path per folder, in a location version control ignores, replacing the old picture whole. It runs no model and needs no network. The destination sits at the far left. Tickets are placed in columns by the longest chain of tickets they wait on, and ordered by number within a column, so adding a ticket never reorders the others. Each state differs by shape, fill, outline or dash as well as by colour, a claimed ticket shows its owner's login, and the picture reads on light and dark displays. Each ticket records the tickets that gave rise to it, and a fog entry may name the ticket it hangs off; with no name it attaches to the destination. Out-of-scope entries sit in a separate box with no edges. The discovery stage redraws without asking after a start, before the resume choice and after a resume. A tested companion command computes the resume choice: the continuing ticket first, then the least explored, up to four options, asked only when more than one ticket is claimable.

## Key Invariants

1. Every ticket file appears in the drawing exactly once; two tickets sharing a number are drawn as two flagged nodes.
2. A missing folder, an unreadable ticket or an edge to a ticket that does not exist fails the command and leaves the previous drawing unchanged.
3. The drawing is never committed, and no committed file links to it.
4. Adding a ticket never changes the order of existing tickets within their column.
5. The resume choice refuses a number two tickets share until one file is renumbered.
6. The drawing is never decision content; the store stays the only record.

## Integration Points

- [pre-epic-discovery](pre-epic-discovery.md) — the stage whose committed store the drawing is built from, and which redraws it at start and resume.
- [discovery-ruling](discovery-ruling.md) — a ruled ticket and its cut-off set are drawn struck through, and the ruling is entered at the resume choice.

## Decision Log

### 2026-12-03 — #1111 — The lead sees a discovery as one drawing and picks the next ticket

A discovery felt like an interrogation with no visible end: the session picked tickets itself and could follow one line deep while others stayed untouched. The drawing is a self-contained picture in an ignored location, because a layered graph with converging edges needs real placement and "never committed" then holds by where the file lives. The command fails closed, because a picture that silently drops a ticket misleads exactly when the store is damaged; duplicate numbers are the exception and are drawn flagged, because both files are valid tickets. Layering is hand-written and ordered by number for stable placement. Origin is a list of ticket file names in each ticket, mirroring the blocking field. The resume ranking is tested code so it is the same every run, and a resolution timestamp finds the last resolved ticket. Refuted alternative: a diagram block inside the committed discovery document, which renders on the hosting site with no new tooling; it lost because it is a second copy of the ticket set in a committed file, and every resolution would conflict on it. Refuted alternative: a graph layout library, which draws fewer crossings on dense graphs; it lost on placement stability and the cost of a new dependency.
