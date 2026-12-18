---
title: "Issue-Sourced Planning"
aliases: ["issues as source of truth", "epic resolver", "materialized epic", "resolve from issue number", "no-commit planning", "epic-meta round-trip"]
touches: ["nexus-pipeline", "committed-queue", "epic-approval-gate", "distiller", "workspace-resolution", "decision-record", "story-identity", "backlog-stub", "verb-reachability", "target-root-convention", "issue-absence-fact", "planning-run-folder", "initiative", "feature-issue-migration", "feature-listing", "resolver-skill-gate", "criterion-id"]
last_updated_by: "#1095"
status: active
verification: verified
---

# Issue-Sourced Planning

Issue-Sourced Planning makes GitHub issues the single source of truth for epic and story planning: nothing is committed at planning, and one deterministic resolver reconstructs the epic from its issue number. The number is the only join key, so any epic filed as issues enters the pipeline through the resolver.

## How It Works

At approval the epic stage files the epic issue and its story sub-issues as children, committing nothing. The resolver later rebuilds the epic from its issue number, fetching the body, sub-issues, and native dependency graph into the existing epic field shape, outside version control. Reconstruction is byte-identical on an unchanged issue graph and fail-closed — an unfetchable sub-issue aborts with no output. A sub-issue carrying the configured record marker — from the shared publishing resolver, matched case-insensitively — is the decision record: kept out of the story set, surfaced as a recoverable field; a second candidate aborts. Frontmatter the issue body cannot carry rides a hidden machine comment the resolver reads back, falling back to recoverable fields alone for a hand-filed epic. In a repository that opts in to features as issues, the feature issue number sits in that frontmatter beside the feature path, so a rebuilt epic still names its feature issue. Downstream stages and the implement command run the resolver command on the number instead of reading a committed file; the entry is deferred to close. In a repository that opts in, the epic stage and both advisory agents find features through the feature listing, and filing writes no feature folder, README or index row.

## Key Invariants

1. GitHub issues are the single source of truth; nothing is committed at planning time.
2. The issue number is the sole join key; the epic reconstructs from the issue graph alone.
3. One deterministic resolver is the only producer — byte-identical on an unchanged graph, fail-closed on any unfetchable sub-issue.
4. The materialized epic is outside version control; a run reports no new tracked file.
5. Output reuses the existing epic field shape and reproduces the native dependency graph exactly; the record is its own field, never a story.
6. Frontmatter round-trips through a hidden machine comment; a hand-filed epic resolves from recoverable fields alone.
7. Stages validate against live issue state; no baseline snapshot is pinned.

## Integration Points

- [nexus-pipeline](nexus-pipeline.md) — stages resolve the epic by number, not committed file.
- [committed-queue](committed-queue.md) — its entry is born at close.
- [epic-approval-gate](epic-approval-gate.md) — files the epic and story issues and commits nothing.
- [distiller](distiller.md) — drains the born-at-close entry.
- [workspace-resolution](workspace-resolution.md) — selects the resolver's target: hub issues, else the local repo.
- [decision-record](decision-record.md) — the record sub-issue classified record-positively and reported beside the stories.
- [story-identity](story-identity.md) — the per-story naming and withdrawal rules this resolver renders.
- [backlog-stub](backlog-stub.md) — the unplanned epic this resolver refuses by name, rather than emitting one whose story set is empty.
- [verb-reachability](verb-reachability.md) — this resolver is now also reachable as a verb on the shared executable, matched byte-for-byte against its script form.
- [target-root-convention](target-root-convention.md) — this resolver now takes its target root through that same convention rather than a bespoke argument of its own.
- [issue-absence-fact](issue-absence-fact.md) — the lookup boundary this resolver reads an epic's facts through, which reports a number matching no issue as a fact rather than a platform failure.
- [planning-run-folder](planning-run-folder.md) — where the epic materializes from before it is filed as the issues this resolver later reconstructs.
- [initiative](initiative.md) — the planning container this resolver refuses by name, instead of reconstructing it as an epic whose stubs read as stories.
- [feature-issue-migration](feature-issue-migration.md) — the migration writes each existing epic's feature issue into the hidden block this resolver reads back.
- [feature-listing](feature-listing.md) — the epic stage and both advisory agents read features from this listing, and filing writes no feature folder.
- [resolver-skill-gate](resolver-skill-gate.md) — keeps every shipped component naming this resolver's command, never its skill, which is only a usage note.
- [criterion-id](criterion-id.md) — an ID kept in the criterion's visible text, so the resolver rebuilds it with no change.

## Decision Log

### 2026-07-22 — #114 — Issues become the single source of truth; a resolver reconstructs the epic

Epic and story planning moved entirely onto GitHub issues, and one deterministic resolver reconstructs the epic from its issue number, so the story text, acceptance criteria, and dependency graph live in one place instead of two copies that drift — the issue humans edit and a committed file the gates validated against. The resolver is the sole producer so every stage sees one reconstruction; it is byte-identical on an unchanged graph to stay safe to re-run and diff; and it fails closed so a dropped story never becomes a silently missing design or close obligation. Frontmatter the issue body cannot hold round-trips through a hidden machine comment, because the filing step strips it while downstream parsers still need it. Refuted alternative: keep the committed planning file as the source of truth and treat issues as a derived mirror — fewer commands to touch, but it fights GitHub's grain (the approval gate, dependency wiring, and sub-issue relationships all live issue-side) and any sync step re-introduces the exact two-copy drift being removed.

### 2026-07-26 — #139 — The record sub-issue is classified out of the story set

Filing the decision record as a sub-issue of the epic made the sub-issue set heterogeneous, so classification became a resolver obligation: a sub-issue is the record only when it carries the configured record marker — record-positive, so an epic with no record (or a hand-filed one) resolves byte-identically to before. The marker comes only from the shared publishing resolver, never a second config reader, so the reading side cannot disagree with what the filing side applied; label names match case-insensitively because the platform treats them as case-insensitively unique and preserves stored casing, so an exact match would silently classify the record as a story — the precise corruption this exists to prevent. More than one record candidate aborts fail-closed: at most one record per epic is an identity conformance, close, and the drain all depend on. Refuted alternative: a title-prefix or body-marker heuristic — zero configuration, but it disagrees with what the filing side actually applied the moment a repository switches classification mode.

### 2026-07-28 — manual — Reciprocal link from story-identity

Mechanical reciprocity fan-out: the story-identity page names this resolver as what renders a
story's issue-number identity and drops a withdrawn one from the materialized epic.

### 2026-08-06 — manual — Reciprocal link from backlog-stub

Mechanical reciprocity fan-out: the backlog-stub page names this resolver's refusal — an epic carrying the unplanned label is rejected by name rather than reconstructed into an epic that plans nothing. Declared by hand because both epics involved had already drained; the edge was dropped at distillation only because a reciprocal bullet did not fit under the pre-#220 body cap.

### 2026-08-23 — #247 — Reciprocal link from verb-reachability

Mechanical reciprocity fan-out: the verb-reachability page names this resolver as now also reachable as a verb on the shared executable, matched byte-for-byte against its script form.

### 2026-08-25 — #248 — Reciprocal link from target-root-convention

Mechanical reciprocity fan-out: the target-root-convention page names this resolver as now taking its target root through that same convention rather than a bespoke argument of its own.

### 2026-09-12 — #564 — Reciprocal link from issue-absence-fact

Mechanical reciprocity fan-out: this resolver reads the target epic's kind and parent through the lookup that now tells an absent issue apart from a platform failure. Absence arrives here as an issue filed as nothing, which the classification refuses by name, so a mistyped epic number is still refused as a missing epic. The repair changes nothing this resolver does; it changes which failures reach it.

### 2026-09-17 — #638 — Reciprocal link from planning-run-folder

Mechanical reciprocity fan-out: the epic this resolver reconstructs now materializes, before filing, from a run folder inside the checkout rather than the harness's session scratch. Nothing this resolver does changes; the epic still resolves from its issue number alone.

### 2026-10-10 — #705 — Reciprocal link from initiative

Mechanical reciprocity fan-out: the initiative page names this resolver's refusal of an issue filed as an initiative, which every stage that resolves an epic now meets.

### 2026-11-21 — #998 — The feature issue number rides the epic's frontmatter

An epic and each stub it files name their feature issue by number beside the feature path. The resolver already returns the frontmatter as filed, so the number survives every rebuild and the resolver's output shape does not change for an unchanged graph. Promotion, reloading a planned epic and splitting a stub carry the number forward from their source. Refuted alternative: derive the number from the relates-to link when the epic is resolved, keeping one copy. It lost because it adds a relationship fetch to the resolver, must filter related issues by kind, and the criteria require the number to be named.

### 2026-11-22 — #999 — Existing epics name their feature issue in the hidden block

The feature-issue migration now writes the feature reference into the hidden machine comment of every existing epic, and adds a hidden block holding only that reference when an epic has none. The rest of the body stays byte-identical, so the resolver reads the same epic plus the feature reference.

### 2026-11-23 — #1000 — Feature lookup moves from the tree to a listing

Opted-in planning stopped reading and writing the feature folders, so filing an epic no longer changes the repository. A stage branches only on the listing's answer, and its answer that features are in the tree selects the old tree reading. One reader of that answer keeps stages from deciding the mode themselves. Refuted alternative: read both the listing and the tree and merge them. It would keep unmigrated features visible. It lost because the two sources disagree once READMEs stop being written. Mechanical reciprocity: the feature-listing page is the listing these stages read.

### 2026-11-29 — #1099 — Reciprocal link from resolver-skill-gate

The resolver's skill became a short usage note, and a gate now blocks any shipped component from naming it, so the two pages link both ways. The resolver itself did not change. The implement command now resolves the epic once in its preflight and passes the result to every session, so no session runs the resolver itself.

### 2026-12-13 — #1095 — Reciprocal link from criterion-id

Criterion IDs live in each criterion's visible text, so a reader of the resolver learns that it rebuilds them with no change of its own.
