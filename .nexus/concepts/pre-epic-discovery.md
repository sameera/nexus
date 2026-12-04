---
title: "Pre-Epic Discovery"
aliases: ["discovery", "decision ticket", "foggy initiative", "underspecified initiative", "discovery loop"]
touches: ["nexus-pipeline", "committed-queue", "distiller", "pr-driven-flow", "discovery-graduation", "fog-referral-gate", "scope-razor", "pipeline-store-exclusion", "discovery-graph", "discovery-ruling", "discovery-store"]
last_updated_by: "#1111"
status: active
verification: verified
---

# Pre-Epic Discovery

Pre-epic discovery is the stage that runs before an epic is planned, and only when the initiative is underspecified, meaning the split itself hangs on decisions nobody has made. It is a multi-session loop whose unit is the decision ticket: a question whose resolution is a decision, never a slice of build work. Its state is a committed folder that sits outside the queue, and the stage creates no issue, comment, or label at any point.

## How It Works

A discovery starts by fixing its destination and confirming its feature once, then creating its folder: a discovery document plus one file per decision ticket. Discovery is done when every functional goal is sharp enough to file as a backlog stub of size M or smaller. Each later session redraws the discovery graph, lets the lead pick one open, unblocked ticket by its number or works the only one, then either routes it by its recorded type to machinery Nexus already has or records the lead's early-end ruling, appends the resolution and one gist line per resolved ticket, commits, redraws, and stops. An agent's output is recorded as evidence and is never a resolution, because a fact is not a decision. A suspicion that cannot yet be phrased as a question waits in a not-yet-specified section until some resolution makes it statable. Work ruled beyond the destination moves out of scope and never returns. A discovery whose resolutions conclude that no build follows ends with a dated lessons note.

## Key Invariants

1. Discovery creates no issue, comment, or label at any point in its life.
2. A decision ticket is a question whose resolution is a decision, never a slice of build work.
3. One decision is resolved per session and that session commits it; an early-end ruling counts as that one decision, and the tickets it alone leads to are ruled out in the same commit; research agents may run in parallel and resolve nothing.
4. Only a session resolves a ticket and writes its index line; an agent's output is evidence.
5. The destination is fixed for the life of a discovery; changing it means closing this discovery and starting another.

## Integration Points

- [nexus-pipeline](nexus-pipeline.md) — the pipeline this stage runs before, and only when the initiative is foggy.
- [committed-queue](committed-queue.md) — the sibling surface this store deliberately sits outside, because that queue holds only closed, drainable entries.
- [distiller](distiller.md) — excludes this store from the diff it distills from, so ungated reasoning never becomes a concept.
- [pr-driven-flow](pr-driven-flow.md) — carries the same exclusion in the range it stamps, so a range holding only discovery prose is refused as empty.
- [discovery-graduation](discovery-graduation.md) — where a finished discovery becomes issues, since this stage files none itself.
- [fog-referral-gate](fog-referral-gate.md) — the test in the epic stage that refers an underspecified intent here.
- [scope-razor](scope-razor.md) — the rule set this stage's document and tickets are labelled under; a resolution is exempt, being a decision made in session.
- [pipeline-store-exclusion](pipeline-store-exclusion.md) — the set this store belongs to, withheld from every diff a Nexus stage derives.
- [discovery-graph](discovery-graph.md) — the drawing built from this store, redrawn at start and resume, where the lead picks the next ticket.
- [discovery-ruling](discovery-ruling.md) — how a resume session ends a line of decisions early as its one decision.
- [discovery-store](discovery-store.md) — the committed folder every session reads and writes; split from this page.

## Decision Log

### 2026-08-11 — #228 — Discovery becomes a stage, over a committed store outside the queue

Nexus answered an underspecified initiative the same way it answered an oversized one, by decomposing it into work-shaped stubs, which assumes the split is already knowable. A pre-epic stage was added so that the decisions the split hangs on become tracked work instead. Its state is committed because discovery is the stage most likely to need more than one person: committing makes the whole loop shareable with version control alone, and it survives the loss of any one machine. The store sits outside the queue because the queue holds only closed, drainable entries, and a discovery is never closed and never drained. Refuted alternative: a committed folder inside the queue carrying no planning file, which costs nothing to add and inherits the drain's existing exclusion unchanged — rejected because it contradicts the queue's stated contract, and because its invisibility would then rest on a filename convention checked during a scan that already walks the whole queue tree. Refuted alternative: a machine-local, ignored store — the cheapest option, and it keeps the trunk clear of in-flight speculation, but a store on one person's disk cannot be handed to a domain expert and does not survive that machine. Refuted alternative: an issue-backed store, with a discovery issue, ticket sub-issues, native blocking, and assignee claims — still the better end state for visibility, and it gets blocking and claiming for free, but it creates two new issue classes plus resolver keys and labels, creates a concurrency problem on a shared issue body, and produces permanent public artifacts for a loop nobody has yet run against a real foggy initiative.

### 2026-09-04 — #284 — Discovery drafts under the same scope rules, and its resolutions are exempt

Scope the epic stage refuses would otherwise enter through the stage that runs before it, so discovery now materializes the initiative as the lead described it, labels the document's not-yet-specified and out-of-scope entries and each ticket's question with the same two-valued vocabulary, and runs the same checker the epic gate runs. Loading a shared rule set is not the new machinery this stage forbids: the ban is on routing a ticket to anything that does not already exist, and the rules have one normative home this stage reads rather than restating. The behaviour is described on the rule set's own page rather than here, because this page is at its capacity and the store splits or links rather than growing a page. Resolutions carry no label at all — a resolution is a decision reached in session and is the model's own by construction, so labelling one would print a single uniform value on every resolution and tell a reviewer nothing. Refuted alternative: label resolutions too, for uniformity across the three drafting stages — it lost as exactly the decoration the two-valued rule exists to avoid.

### 2026-09-07 — #405 — Reciprocal link from pipeline-store-exclusion

Mechanical reciprocity fan-out: the discovery store's exclusion moved from a path restated in two places into one named set carrying the reason it belongs. Analyze and close withheld nothing before and now withhold this store too, so ungated in-flight reasoning no longer reaches either gate as shipped behaviour.

### 2026-12-03 — #1111 — The lead picks the next ticket, and may end a line early

A session no longer claims a ticket itself: it redraws the discovery graph and the lead picks by number, because a self-picking session could follow one line several levels deep while others stayed untouched. A resume may instead record the lead's ruling that a ticket is beyond the destination, and that ruling with its cut-off tickets is the session's one decision, because committing the cascade separately would leave the store inconsistent between commits. The drawing and the ruling are described on their own pages, and the store's placement and index rules moved to a new discovery-store page, because this page passed its capacity. Refuted alternative: rule only the chosen ticket and let later sessions rule the rest one by one, which keeps the one-decision rule literal; it lost because ending a line in one session is the purpose of the change.
