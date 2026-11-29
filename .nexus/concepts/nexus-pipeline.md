---
title: "Nexus Pipeline"
aliases: ["delivery pipeline", "pipeline stages", "System A", "spec-driven pipeline"]
touches: ["forcing-function-razor", "committed-queue", "story-as-unit", "epic-approval-gate", "scratch-capture", "pr-driven-flow", "issue-sourced-planning", "decision-record", "conformance-gate", "pre-epic-discovery", "fix-lane", "unattended-epic-implementation"]
last_updated_by: "#1087"
status: active
verification: verified
---

# Nexus Pipeline

Nexus is a lean, spec-driven delivery pipeline assisting product and project management — turning intent into validated, decision-grade specs. Its stages are setup, discovery when the initiative is foggy, epic, decision record, analyze, and close; it plans and gates the work but leaves implementation to engineers.

## How It Works

Setup bootstraps the project's ground truth and product context. Discovery runs before the epic stage, and only when the initiative is underspecified. Discovery resolves what decisions are needed for the split and produces functional goals the epic stage files. The epic stage turns a capability description into a right-sized epic, filing its stories at one approval gate. The decision-record stage files a record as an approvable sub-issue of the epic issue. Analyze checks the code against the acceptance criteria and the record's invariants. Analyze refuses to run while the record is unapproved. Close refuses to run while any sub-issue is open. Once none is, it emits a close record into the queue and closes the epic. Each stage keeps only what forces a human decision; code generation stays outside it. Under issue-sourced planning, the epic resolves from its issues. The queue entry is born at close and feeds the store after merge. Analyze and close can run against a pull request. On a pull request built by hand, the lead runs the test-run command from their own checkout before analyze, so the verdict can mark guarantees from a test result. Design can import an out-of-band doc. External work still distills.

## Key Invariants

1. The pipeline assists product and project management; it does not own or gate implementation. One optional command, which no stage calls, implements an approved epic unattended.
2. ~~The stages are setup, epic, high-level design, analyze, and close.~~
3. ~~The stages are setup, epic, decision record, analyze, and close.~~ The stages are setup, epic, decision record, analyze, and close. Discovery is an optional stage before the epic, run only when the initiative is underspecified.
4. Each stage keeps only outputs that force a human decision.
5. The user story is the terminal planning unit; the pipeline does not decompose below it.
6. Under issue-sourced planning, the epic lives on its issues. The queue entry is born at close.
7. An unapproved record blocks analyze and close. The check reads the issue graph alone.

## Integration Points

- [forcing-function-razor](forcing-function-razor.md) — applied stage by stage to keep the pipeline lean.
- [committed-queue](committed-queue.md) — the handoff each epic's stages fill.
- [story-as-unit](story-as-unit.md) — the terminal planning unit the pipeline stops at.
- [epic-approval-gate](epic-approval-gate.md) — where the epic and its stories are filed.
- [scratch-capture](scratch-capture.md) — read as hints by analyze and close; no stage deletes it (the distiller drains it with the entry).
- [pr-driven-flow](pr-driven-flow.md) — the pull-request variant of analyze and close.
- [issue-sourced-planning](issue-sourced-planning.md) — the storage model: issues, not a committed file.
- [decision-record](decision-record.md) — the design stage's artifact; analyze and close block while it is unapproved.
- [conformance-gate](conformance-gate.md) — the receipt analyze leaves and close reads as a hard precondition.
- [pre-epic-discovery](pre-epic-discovery.md) — the optional stage before the epic, run only when the initiative is foggy.
- [fix-lane](fix-lane.md) — the lane a change takes when it is too small to justify these stages, bypassing them entirely.
- [unattended-epic-implementation](unattended-epic-implementation.md) — the optional command that implements an approved epic unattended; the one exception to leaving implementation to engineers.

## Decision Log

### 2026-06-09 — bootstrap — 0001: assist planning, leave implementation to engineers

Scoped the pipeline to assist product and project management and to leave implementation to engineers, keeping the code-generation step outside Nexus. The considered alternative — a pipeline that also drives implementation and quality assurance — was rejected: owning the code-generation step is exactly the over-generation engine the refactor removes, and gating implementation drags the lean judgment pipeline back into heavyweight per-task artifacts.

### 2026-06-29 — bootstrap — 0010: stages settle to setup, epic, design, analyze, close

The separate task-decomposition stage was cut and story-issue filing folded into the epic stage behind an approval gate. The considered alternative — keeping a distinct stage to sequence stories and file their issues — was rejected as a consumer-less extra hop the approval gate already subsumes.

### 2026-07-04 — manual — Reciprocal link from scratch-capture

Mechanical reciprocity fan-out: the scratch-capture page names the close stage as its sole consumer.

### 2026-07-18 — #67 — Close retains scratch; analyze also reads it

The close stage stopped deleting scratch and the analyze stage began reading it as soft context, because moving scratch into the committed entry made it visible on the PR head at review time and let the distiller's entry-deletion drain it — so close owns no cleanup and analyze can explain a divergence without the rationale being machine-local. Refuted alternative: keep close as the sole scratch consumer that deletes after its checkpoint — it wastes the now-reviewable rationale at analyze time and re-imposes a bespoke deletion the committed model removes.

### 2026-07-20 — #101 — A design-doc import bridge and a pull-request execution variant

High-level design gained an import that derives the decision record from an out-of-band design doc while the queued epic still supplies the scope, so work planned outside the pipeline gains the rationale channel the drain reads — and a stated decision missing its why or a viable alternative raises a clarification rather than shipping unsupported. The analyze and close stages also gained an additive pull-request execution variant. Refuted alternative: transcribe such rationale by hand, or distill the raw session and scratch — the first is unsupported and error-prone, the second launders ungated capture into the store the drain reads only curated records for.

### 2026-07-22 — #114 — Planning moves onto issues; the queue entry is born at close

The storage model changed pipeline-wide: the epic and its stories live on GitHub issues as the single source of truth, and every stage obtains the epic by resolving its issue number rather than reading a committed planning file. Because nothing is committed at planning, the committed queue entry is born at close, so the queue holds only closed, drainable entries. This collapses the two-copy drift between the issue and a committed file, and lets a hand-filed epic enter the pipeline through the resolver. Refuted alternative: keep the committed epic file and mirror it from issues — but the mirror is the second copy that drifts, which the whole change exists to remove.

### 2026-07-26 — #139 — The design stage files an approvable record; the gates read the issue graph

The design stage now files its decision record as a sub-issue of the epic issue, and approval became the native act of closing it — so analyze refuses to run while the record is unapproved (producing nothing, since close reads a missing receipt as "analyze never ran"), and close broadened its all-stories-closed gate to any open sub-issue, which makes an unapproved record block the epic through a mechanism that already exists. The design-warrant itself is a label applied at filing and revocable by the design stage's no-design-needed outcome, so a simple epic completes the pipeline with no record and no waiver. Refuted alternative: a separate record-approval check at close — a parallel gate for what the existing open-sub-issue gate already expresses, with a bypass surface the broadened gate deliberately lacks.

### 2026-07-26 — #151 — The design stage takes its artifact's name

Since the record became an approvable sub-issue, the design stage no longer produces a high-level design document, yet the stage kept the old name — the last surface named for a retired artifact. The stage was renamed to match the decision record it actually files, as a hard cut with no deprecated alias: the command set is small and self-documenting, and the lean rule cuts anything that forces no decision. Historical documents keep the old name — they record what was true when written, and rewriting them would falsify history. Refuted alternative: keep a deprecated alias under the old name — rejected because an alias is an artifact nobody decides anything with, and the old name would keep teaching the retired vocabulary.

### 2026-07-28 — manual — Reciprocal link from conformance-gate

Mechanical reciprocity fan-out: the conformance-gate page names this pipeline as the stage
pair — analyze and close — its receipt sits between.

### 2026-08-11 — #228 — The pipeline gains an optional discovery stage before the epic

The pipeline had one answer for scope that was too large and no answer for scope nobody could yet state, so an underspecified initiative was decomposed into work-shaped stubs as though the split were knowable. Discovery was added ahead of the epic stage to resolve the decisions the split hangs on, and it runs only when the initiative is foggy: scope that is big but clear keeps the existing decomposition path. Discovery writes no issue, comment, or label of its own, so the pipeline gains no second issue-creating surface, and the issues appear only when the epic stage consumes the finished discovery. Refuted alternative: keep answering both problems with the sizing gate, which needs no new stage at all — rejected because it produces a plan whose slices were guessed, which is the speculative over-generation this pipeline exists to prevent.

### 2026-09-05 — #263 — Reciprocal link from fix-lane

A change too small to justify the stages now has somewhere else to go. The lane sits beside this pipeline rather than in it: it files no issue, gates nothing, and adds no stage here. The pipeline's own stages and their order are unchanged.

### 2026-10-31 — #928 — An optional command implements an approved epic unattended

The pipeline's stages still do not write code, but Nexus now ships one optional command that does, run only when a lead chooses it. This narrows decision 0001 from "the pipeline leaves implementation to engineers" to "no stage implements; one optional command can". Refuted alternative: keep the script in this repository only. An adopter receives only the published package, so the script would never reach them.

### 2026-11-29 — #1087 — A hand-built pull request gets a test run before analyze

Analyze never runs the test suite, because its worktree installs no dependencies and environment failures would read as broken guarantees. So on a pull request built by hand, the lead runs the separate test-run command from their own checkout, where dependencies are installed, before analyze. The implement command runs it itself. Both kinds of pull request then get the same result in the same form. Refuted alternative: analyze runs the suite in its worktree when no result exists, which needs no extra step from the lead, but would turn environment failures into false critical departures that block close.
