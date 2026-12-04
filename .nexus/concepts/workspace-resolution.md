---
title: "Workspace Resolution"
aliases: ["multi-repo workspace", "workspace manifest", "hub pointer", "single-repo fallback", "workspace resolver"]
touches: ["remote-identity-normalization", "bare-name-guard", "portable-tooling", "nexus-setup-cli", "issue-sourced-planning", "publishing-config-resolution", "hub-settings-layer", "workbook-store", "range-entry-diff", "committed-queue"]
last_updated_by: "#1130"
status: active
verification: verified
---

# Workspace Resolution

Workspace resolution makes a multi-repo product declared and discoverable: one manifest in the hub names the hub and its members, and a thin pointer in each member names only the hub. One deterministic resolver reads these to produce an identical workspace description from any checkout, falling back to single-repo behavior when neither is present.

## How It Works

The hub manifest is the single source of truth for the hub, its members, and each member's remote and checkout name. A member's pointer only locates the hub; on disagreement the manifest wins.

A checkout's role follows its artifact: a manifest makes it the hub, a pointer a member that finds the hub as a named sibling and reads that manifest. Both converge on a deep-equal description — the parity guarantee — which also fixes each repo's docs root. Neither artifact means single-repo mode, unchanged.

Three read-outs surface it: full status, resolved docs root, and the manifest's optional workspace-wide publishing defaults.

Resolution now walks upward from wherever it's given, bounded to the checkout's own top-level directory so an unrelated ancestor project's marker is never crossed into. When no marker exists in that walk, the reported root is the enclosing repository's top level, not the directory resolution started from — a caller nested several levels deep gets the real project boundary back, and every downstream role comparison keys on that reported root.

## Key Invariants

1. The hub manifest is the sole authority for membership; a pointer locates the hub but never redeclares members; disagreement is reported, never inferred.
2. Resolution from the hub and from any member yields an identical workspace description.
3. One deterministic resolver is the only producer of workspace context; no command re-derives it. Declared publishing defaults are carried verbatim, never resolved here.
4. Resolution is strictly read-only: it reports missing checkouts and never clones, fetches, or mutates.
5. With no marker found anywhere in the upward walk — bounded to the repository's own top-level boundary, which it never crosses — single-repo behavior is unchanged, except the reported root is that enclosing boundary, never a verbatim echo of the caller's starting directory.
6. Every failure names the artifact, the entry, and expected-versus-actual state.
7. A missing member checkout is reported state; only a missing hub, undeclared member, or malformed manifest is a hard failure.

## Integration Points

- [remote-identity-normalization](remote-identity-normalization.md) — resolution compares git remotes through this rule to verify a pointer names its hub and to reject a member sharing another's remote.
- [bare-name-guard](bare-name-guard.md) — every manifest and pointer name is validated as a bare segment first.
- [portable-tooling](portable-tooling.md) — that tooling consults this resolver at run time; the resolved context reports no location for it.
- [nexus-setup-cli](nexus-setup-cli.md) — writes the manifest and pointer this resolver reads, re-resolving for parity.
- [issue-sourced-planning](issue-sourced-planning.md) — the epic resolver reads this for its target.
- [publishing-config-resolution](publishing-config-resolution.md) — the defaults carried here are the lower half of that resolver's hub layer, below the hub's own settings, inherited per key.
- [hub-settings-layer](hub-settings-layer.md) — reads the hub's own settings from the hub checkout this resolver located and verified, above the defaults carried here.
- [workbook-store](workbook-store.md) — the resolver decides which member checkout a workbook belongs in; a hub checkout is refused.
- [range-entry-diff](range-entry-diff.md) — resolves each repository a range entry names to its checkout, in a hub.

- [committed-queue](committed-queue.md) — the status read-out names a member checkout still holding one of that queue's entries, until the copy is gone.

## Decision Log

### 2026-07-12 — #38 — Two committed artifacts plus one deterministic resolver

The hub manifest is the single source of truth and each member carries only a thin hub-locating pointer, so adding a member stays a two-file change and a member never needs the workspace's full shape to work locally. One shared resolver is the sole producer of workspace context — that is what makes parity hold and lets every later multi-repo capability consume resolution instead of re-deriving it — and single-repo mode is an explicit branch on the absence of both artifacts, so existing projects stay untouched. Refuted alternative: let each member discover the hub by scanning sibling folders for a manifest and drop the pointer file — viable and one fewer artifact, but a member checked out beside several siblings has no deterministic way to know which sibling is the hub and would silently pick the wrong one.

### 2026-07-14 — #44 — The hub's portable-tooling location is part of resolved workspace context

Resolution now also produces where a hub's vendored portable tooling lives, so that location has a single authoritative producer rather than being re-derived by each consumer. This extends the resolver's role as the sole producer of workspace context: renaming the committed tooling directory is a migration across every hub clone, so pinning its location in one place keeps a later rename a single change. Refuted alternative: let each consumer compute or hard-code the tooling location itself — one fewer field on the resolved description, but it scatters the same path across consumers that then drift independently and turns any relocation into a hunt for every copy.

### 2026-07-15 — #49 — Reciprocal link from close-entry-migration

Mechanical reciprocity fan-out: the close-entry-migration page names this resolver as the source of the role and hub location a member close consumes before relocating the entry.

### 2026-07-16 — #60 — The resolver owns the member-vs-hub collision rule; a canonical writer counterpart

The parser now rejects a manifest where a member reuses the hub's sibling name or remote identity, extending the remote-identity rule from member-vs-member to also cover the hub — the shape authority must own the rule so the read and write sides cannot diverge. This epic's setup CLI is that write side: its init and add-repo writers render a candidate and run it back through this parser, writing only when resolution accepts it unchanged, so the resolver stays the single acceptance oracle for workspace shape. Refuted alternative: a CLI-side pre-check comparing the new member against the hub remote — works for the writer, but creates a second copy of collision logic the single-authority invariant forbids.

### 2026-07-18 — #74 — The per-repo docs root is resolved context, defaulted by role

The resolver now produces where each repo keeps its human docs — its docs root — as one more value on the workspace description, defaulted by role: the repo root for a hub, a docs subdirectory for a member or single-repo project, with an optional hub override. Placing it here gives the fact a single producer, so the atlas generator, the doc-link builder, and the drain read it rather than each assuming a fixed location and drifting apart. Refuted alternative: keep the override in each checkout's local settings, beside the existing cross-reference URL — no manifest change needed, but local settings are per-checkout and invisible from another checkout, so a member's value could not be seen when resolving from the hub, breaking the parity guarantee; a shared workspace fact cannot live in per-checkout state.

### 2026-07-19 — #81 — Planning surfaces read the docs root through a dedicated read-out

The single-producer guarantee now provably covers the planning surfaces, not only the derived-artifact ones. A dedicated single-value read-out over the resolver's existing docs-root selector lets the epic, close, setup, and design commands — and the product-manager and architect briefs they invoke — obtain the resolved docs root once per run and prefix it onto the unchanged taxonomy, instead of writing to a fixed docs location a docs-only hub does not use. The per-feature container path is resolved once when the feature is created and recorded in the queue entry; close reads that recorded value rather than re-resolving, so its writes land under the same root as the artifacts they belong to. A resolution failure surfaces the resolver's named diagnostic and stops the command — only a context doc genuinely missing under a successfully resolved root is treated as absent, preserving reference-if-present. Refuted alternative: re-resolve the docs root at each stage instead of recording it — every command stays self-contained, but it creates two sources of truth that disagree exactly when an override changes or the entry migrates between checkouts, landing the close-time writes under a different root than where the feature was created.

### 2026-07-19 — #87 — The product-manager brief's residual path references now read the docs root too

The docs-root read-out reached most of the product-manager brief when the planning surfaces moved, but three references it uses at runtime — its prior-decisions check, its project-templates check, and the decision-record path it recommends — still carried a hardcoded default and were missed by that sweep. They now read the same resolved value instead, so a workspace whose docs root isn't the default no longer sends the brief looking in, or recommending, the wrong place. No new mechanism: this closes a gap in the one already in place. Refuted alternative: leave the gap and treat it as within tolerance since the surfaces are read-time defaults, not write-time — rejected because a wrong read is the same silent-drift failure the docs-root read-out exists to prevent, whether the surface reads or writes.

### 2026-07-22 — #114 — Reciprocal link from issue-sourced-planning

Mechanical reciprocity fan-out: the issue-sourced-planning page names this resolver as what selects the epic resolver's target — the hub's issues in a workspace, the local repo in single-repo mode.

### 2026-07-24 — #121 — The manifest carries publishing defaults it never resolves

Workspace-wide publishing defaults belong in the manifest because they are a shared workspace fact — a member must see them from the hub, which per-checkout local settings could never provide without breaking the parity guarantee. The manifest carries them verbatim and validates them as strictly as it validates the hub and members, but deliberately stops there: applying the precedence chain over them stays with the publishing resolver, so shape authority and resolution authority do not blur. Inheritance is per key rather than block-replacement, so a member overriding one default still inherits the rest. Refuted alternative: resolve the merged result here and hand consumers a finished value — fewer moving parts for the caller, but it would put a second copy of the precedence chain inside the shape authority, exactly the duplication the publishing epic exists to remove, and it would force this resolver to know about per-item frontmatter it has no business reading.

### 2026-08-25 — #248 — The upward walk is bounded to the repository boundary and reports where it landed

Resolution now walks upward from whatever directory it's given rather than requiring the caller to already stand at a marker, bounded to the repository's own top-level so it can never cross into an unrelated ancestor project's configuration — a checkout beneath a shared worktrees directory or a developer's home directory no longer risks silently adopting a stranger's workspace. The single-repo fallback correspondingly reports the enclosing repository's top-level directory rather than echoing the caller's starting directory verbatim, since every planning capability that resolves without a marker uses that value as where its own state lives; echoing a nested directory back would let a caller one level too deep create a second, stale store beside the real one. Refuted alternative: leave the walk unbounded, matching the simplest existing marker search already in the codebase — it needs no boundary decision, but the same cross-project hazard this project's own configuration resolver already guards against on its other side would remain open on this one.

### 2026-08-27 — #257 — The resolved context stops reporting a tooling location

The resolved workspace description no longer carries where a hub's toolkit lives, and the constant naming that in-repo directory went with it. The field existed to give one authoritative producer for a path that a rename would otherwise have to be hunted for across consumers; with no copy placed inside any repository there is no such path left to produce, so the field's whole reason went with the arrangement rather than the field being repointed at an install location. Resolution's remaining outputs are unchanged, and the tooling still consults this resolver in the other direction — to find member checkouts and the docs root — so the relationship survives with only its direction reversed. Refuted alternative: keep the field and point it at wherever the toolkit is installed, which reads as continuity but makes the resolver an authority on machine-level layout it has no artifact to read.

### 2026-09-07 — #405 — Reciprocal link from workbook-store

Mechanical reciprocity fan-out: a workbook belongs to the member repository whose roadmap it teaches, and that placement is decided by asking this one resolver rather than by re-deriving workspace shape. Creating a workbook in a hub checkout is refused, and the refusal names the members the workspace declares.

### 2026-09-10 — #212 — Reciprocal link from aggregated-epic-receipt

Mechanical reciprocity fan-out: the search for a story's published verdict now spans the hub and every declared member that is checked out, rather than the invoking checkout alone. A declared member with no local checkout is one place fewer searched, never a failure.

### 2026-09-10 — #214 — Reciprocal link from range-entry-diff

Mechanical reciprocity fan-out: the drain's range reader asks this resolver for the checkout of every repository its entries name, and falls back to the current checkout's own identity where no workspace is declared. What the resolver produces is unchanged.

### 2026-09-11 — #215 — Reciprocal links: the member close goes, the queue read-out arrives

Mechanical reciprocity fan-out, both directions in one entry. A member close no longer reads a role and hub location here before relocating an entry, because that close is retired, so that edge is removed; the role this resolver reports is now what refuses a close in a member checkout outright. In its place, the status read-out gained a line naming any member checkout whose committed queue still holds an entry, and saying whether it has already been relocated to the hub. That line persists until the member-side copy is gone, so a leftover copy cannot become silently permanent. Resolution itself is unchanged.

### 2026-10-04 — #829 — Reciprocal link removed: aggregated-epic-receipt retired

Mechanical reciprocity fan-out: the epic-wide receipt that searched every declared repository for a story's verdict is retired, so the edge is removed. The pull request that completes an epic now carries the epic-level judgment.

### 2026-11-07 — #1001 — The manifest defaults become the lower half of the hub layer

A member now takes the hub's own settings as well as the workspace-wide defaults this resolver carries, and the hub's own settings win over those defaults key by key. This resolver still reads no settings file. It locates and verifies the hub checkout, and the new [hub-settings-layer](hub-settings-layer.md) page reads the hub's settings from that checkout, so the read inherits this resolver's name and remote checks. The reciprocal edge to that page is added here. **Refuted alternative:** have this resolver read the hub's settings and carry them in the workspace description. It would put a settings reader inside the one producer of workspace shape and change the description every checkout must agree on.

### 2026-12-04 — #1130 — A worktree finds its hub, and each engineer can say where checkouts live
Commands run from a linked git worktree stopped with a missing-hub error, because the hub was looked for only beside the worktree. The resolver now also looks beside the worktree's primary checkout. Engineers whose checkouts are not siblings can now put each path in a gitignored local file beside the committed manifest or pointer, and a local settings file can override shared settings key by key. A worktree uses its primary checkout's local files, because gitignored files do not reach a worktree. A local file alone never makes a repo a hub or a member: the committed files still decide the role. Refuted alternative: putting absolute paths in the committed manifest. That would force every engineer to use the same folder layout.
