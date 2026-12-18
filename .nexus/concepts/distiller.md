---
title: "Distiller"
aliases: ["System B", "distillation engine", "concept distiller", "the drain"]
touches: ["concept-store", "committed-queue", "distillation-pr", "code-anchors", "scratch-capture", "portable-tooling", "taxonomy-filing-gate", "drift-advisory", "pr-driven-flow", "issue-sourced-planning", "decision-record", "record-digest", "ephemeral-handoff-entry", "durable-close-record", "concept-page-capacity", "finding-severity", "pre-epic-discovery", "verb-reachability", "prose-translation", "prose-verification", "fix-lane", "fix-razor", "pipeline-store-exclusion", "intake-lane", "multi-pr-close", "range-entry-diff", "planning-run-folder", "on-demand-stage-contract", "drain-invocation", "reading-list", "entry-admission", "retroactive-implementation", "landed-change-record"]
last_updated_by: "#1192"
status: active
verification: verified
---

# Distiller

The distiller drains queue entries into the concept store. It draws what changed from the merged diff and why from closed records. It infers the mapping and applies it through a reviewed pull request.

## How It Works

Which entries it admits follows the entry-admission concept. It recomputes each entry's diff from the range stamped at close and from no other source, determines the reason using precedence rules, and maps both to per-concept deltas. The reciprocity step never drops, demotes, or compresses an interaction to fit a page. When an interaction is too large for one bounded bullet, it is declared as two edges. The distiller splits a page only when that page's own content overflows. It writes the store only when each entry's merge is applied. Every page it creates or updates, along with the pull-request body, are translated and verified before the validator reads them. The distiller is the only stage given grounding sources: the epic and the decision record. A page's wording can therefore be borrowed from them rather than left abstract. A record that opens with the as-built statement has each entry it yields say that the retroactive run, not the lead, decided it.

## Key Invariants

1. It is the single producer of the concept store.
2. The what is the recomputed, never-stored diff; the why is the hash-verified record issue body, else the committed decision record, else the close record; a mismatch hard-errors with no waiver.
3. ~~Judgment is the model's; the reciprocity, anchor, and validator steps are deterministic.~~ Judgment is the model's; the reciprocity, anchor, prose-verification and validator steps are deterministic.
4. ~~A validation failure blocks the apply; a failing page is never shipped.~~ A blocking validation result stops the apply and a failing page is never shipped; an advisory never blocks and is carried to the reviewer.
5. It infers the concept mapping itself. The epic's reading list names pages for planning and the conformance gate to read; it is never a drain input and never decides which pages a drain writes.
6. ~~Draining is a manually-invoked curated step, not an automated trigger; recovery from a closed epic issue is an explicit per-entry request, never a discovery scan.~~
7. Input is only gated entries and the recomputed diff, never plans or ungated capture; decision-only memos drain diff-less into logs.

## Integration Points

- [concept-store](concept-store.md) — the store it is sole producer of.
- [committed-queue](committed-queue.md) — the entries it drains.
- [distillation-pr](distillation-pr.md) — the reviewed write it applies through.
- [code-anchors](code-anchors.md) — derived sidecars regenerated per touched concept.
- [scratch-capture](scratch-capture.md) — an input boundary, never read.
- [portable-tooling](portable-tooling.md) — the installed toolkit a hub drain derives its cross-repo diff through.
- [taxonomy-filing-gate](taxonomy-filing-gate.md) — the filing decision and gate.
- [drift-advisory](drift-advisory.md) — the non-blocking decay report.
- [pr-driven-flow](pr-driven-flow.md) — the flow whose stamped range supplies the diff.
- [issue-sourced-planning](issue-sourced-planning.md) — the model producing born-at-close entries.
- [decision-record](decision-record.md) — the record issue the why is fetched from.
- [record-digest](record-digest.md) — the verification gating that fetch.
- [ephemeral-handoff-entry](ephemeral-handoff-entry.md) — the version-ignored entries it also discovers and drains.
- [durable-close-record](durable-close-record.md) — the close comment a lost entry is rebuilt from.
- [concept-page-capacity](concept-page-capacity.md) — the cap it applies, and the only condition under which it splits a page.
- [finding-severity](finding-severity.md) — the two-class validation result it gates on by exit status alone.
- [pre-epic-discovery](pre-epic-discovery.md) — the ungated store its behavioral diff excludes, alongside the queue.
- [verb-reachability](verb-reachability.md) — its atlas, validator, entry-diff, drift-advisory and registry-seeding steps are now also reachable as verbs on the shared executable, alongside their standalone forms through the duplication window.
- [prose-translation](prose-translation.md) — translates every page and pull-request body it writes, and takes grounding sources here alone.
- [prose-verification](prose-verification.md) — proves each translated page kept its regions and tracked items before the validator runs.
- [fix-lane](fix-lane.md) — the other producer of drainable entries, whose entries it drains beside the epic ones.
- [fix-razor](fix-razor.md) — the bound it enforces on a fix entry's page writes before opening its reviewed write.
- [pipeline-store-exclusion](pipeline-store-exclusion.md) — the one definition its behavioural diff reads, rather than restating the store paths.
- [intake-lane](intake-lane.md) — the third producer of drainable entries; the drain verifies its pull-request fingerprint before reading its why.
- [multi-pr-close](multi-pr-close.md) — the writer of the stamped range list.
- [range-entry-diff](range-entry-diff.md) — the reader that turns a stamped range list into one change set per pull request, in landed order.
- [planning-run-folder](planning-run-folder.md) — a planning draft sitting under the same scratch area; neither its shape nor a close record matches what this scan looks for, so it is never listed, aged or drained.
- [on-demand-stage-contract](on-demand-stage-contract.md) — the way this stage is partitioned: it resolves its run shape first and reads only the contracts that shape names, so an ordinary drain reads none of them.
- [drain-invocation](drain-invocation.md) — who starts a drain and what approves its pull request, split from this page.
- [reading-list](reading-list.md) — names pages for planning and the gate to read; never a drain input.
- [entry-admission](entry-admission.md) — which entries a drain takes; split from this page.
- [retroactive-implementation](retroactive-implementation.md) — files the as-built records whose reasons the drain attributes to the run, not the lead.
- [landed-change-record](landed-change-record.md) — the record it makes on a feature for each drained fix or intake entry.

## Decision Log

### 2026-06-14 — bootstrap — 0006: synthesis lives in the distiller

Located all synthesis in the distiller: the pipeline stays dumb and emits only human prose, while the distiller reads the diff and records and infers the concept mapping. The considered alternative — having the close stage pre-produce the structured concept list — was rejected because it pushes machine synthesis onto the human surface and pre-guesses concept boundaries before the final merged code exists, whereas a single post-merge synthesizer sees the final state of every drained epic and reconciles once.

### 2026-07-03 — bootstrap — 0012: draining is a manual curated step, not an auto-trigger

Fixed the drain trigger as a manually-invoked curated step: a human runs the distiller after a feature with a queue entry merges, backed only by the built-in thirty-day drain age flag. A capability ladder is climbed only as scale forces it — manual now; then a plain check that detects undrained closed entries and nags; and only at sustained volume a scheduled headless run that opens the reviewed pull request plus a deterministic deletion step on its merge. The considered alternative — an unattended trigger that runs the distiller automatically on every merge — was rejected: it reintroduces the unattended write the reviewed-pull-request rule removed, merely relocated, and is speculative machinery for a single-entry queue. Resolves the cadence question left open by 0007; reviewer assignment stays open.

### 2026-07-04 — manual — The distiller never consumes plans

The distiller's data model is *what* from the merged diff and *why* from human-gated records; an engineer's plan is neither — it is pre-implementation speculation that routinely diverges from what ships, so distilling from plans risks recording rationale for code that never landed. Decision-only memos, by contrast, are gated queue artifacts and drain diff-less into decision logs. Refuted alternative: consuming captured plan-mode plans to enrich technical detail on concepts and anchors — attractive as free signal, but it breaks the diff-is-ground-truth model and depends on a sometimes-there input only some engineers' tooling produces.

### 2026-07-04 — manual — Reciprocal link from scratch-capture

Mechanical reciprocity fan-out: the scratch-capture page names this distiller as the consumer that never reads it.

### 2026-07-04 — manual — Atlas regeneration joins the deterministic steps

A derived orientation page must never drift from the pages it maps, so rebuilding the human atlas is mechanics-as-code on every drain, gated by the same validation that blocks a failing page — the drain ships only when the atlas matches the active pages.

### 2026-07-14 — #44 — The deterministic steps select their runner by workspace role

The validator and atlas-regeneration steps now choose their runner from the checkout's role: a single code repo runs the in-repo tooling exactly as before, and a docs-only hub runs the vendored portable form. The choice reads the same committed artifacts that already mark a checkout's role and forbids any new heuristic, so it cannot drift from how the rest of the system determines that role, and single-repo distillation stays unchanged. Refuted alternative: one unified invocation that always runs the compiled portable build in both contexts — simpler, and it makes parity trivially structural, but it demotes the in-repo source to mere build input, forces the build to be produced and committed inside code repos too, and changes the single-repo mechanism, breaking the guarantees that the in-repo tooling stays the executed authority and that single-repo distillation is untouched.

### 2026-07-15 — #49 — Reciprocal link from close-entry-migration

Mechanical reciprocity fan-out: the close-entry-migration page names this distiller as the consumer that recomputes a migrated epic's diff from the stamped range and drains the relocated entry once it sits beside the concept store.

### 2026-07-15 — #54 — Workspace-aware sourcing of the what

Draining from a docs-only workspace hub, the distiller now sources the what across repos: each entry's diff is recomputed from its recorded landed range inside the correct member checkout, code anchors and provenance are qualified by member repo, and one pass reports drain health for the whole hub queue. All of it is gated on the presence of the hub manifest, so a single-repo drain is unchanged. The considered alternative — keep the introducing-commit diff as a first-try fast path and fall back to the recorded range — was rejected because after an entry migrates to the hub its introducing commit is the migration commit, so that path would return the migration's file moves, a confidently wrong diff; in a hub the recorded range must be the sole authoritative diff source, never a fallback. The drain only ever reads a member checkout — never cloning, fetching, or mutating one — and a missing checkout, an unreachable recorded revision, or a missing range stamp is a hard per-entry error, never a silent empty diff.

### 2026-07-18 — #67 — Per-user scratch rides inside entries but is never a drain input

Committed engineer scratch now lives inside the very queue entries the distiller drains, so the boundary that the distiller never reads scratch had to become active rather than incidental: the existing queue-path exclusion keeps the scratch out of the what, and an explicit rule keeps the per-user directories out of the why — no concept ever derives from them. Refuted alternative: mine the committed stubs to enrich concept rationale now that they are conveniently in-tree — attractive free signal, but it breaks the diff-is-ground-truth model and launders ungated capture into the gated store.

### 2026-07-18 — #74 — The drain follows the resolved atlas location, holding no docs-path literal

The drain's atlas regeneration, its sync check, its staged file set, and its completion report all follow the docs root the resolver produces, rather than a hardcoded docs-directory location. A single-repo drain is unchanged, because the resolved location there is still that same docs subdirectory; a docs-only hub drain writes the atlas at the hub root, never recreates a docs directory the hub does not use, and names the real location in its report. Sourcing the path from the same producer the generator uses keeps one answer across regenerate, check, stage, and report — the literal was the last place the old fixed-location assumption survived.

### 2026-07-20 — #94 — The drain becomes the taxonomy's steward: filing and a drift advisory

The distiller gained two stewardship behaviors, each split into its own concept rather than grown onto this already-full page: during synthesis it files every new concept under a best-fit domain and stops at a three-way gate when none fits, and among its deterministic steps it now runs a non-blocking drift advisory that reports taxonomy decay into the PR body. Both are gated on a registry's presence, so a drain with no registry is byte-for-byte unchanged. Refuted alternative: describe filing and the advisory inline here — rejected because the page is already at its word cap and the store's discipline splits a concept that no longer fits rather than growing it.

### 2026-07-20 — #101 — Single-repo derivation goes range-first, with a single-entry continuation mode

Single-repo diff derivation now prefers the recorded landed range, with the introducing-commit scan only a fallback for a legacy entry whose range is unreachable — converging single-repo onto how a hub drain already derives. On a close-prepared distillation branch the drain continues in place: it drains exactly that one entry rather than the whole queue, skips cutting a branch, and gates on the recorded range head being reachable from the trunk. Refuted alternative: keep the introducing-commit scan first and whole-queue batching — rejected because on a close-prepared branch the most recent add to the entry is the close commit, so that scan is degenerate, and batching strands entries closed on their own branches and misreports them as overdue.

### 2026-07-22 — #114 — The drain tolerates a born-at-close entry with no decision record

Under issue-sourced planning the committed entry is born at close and, until the durable decision-record home lands, carries no decision record — so the drain now reads the decision record only when present and falls back to the close record's key decisions and deviation rationale as the sole source of the why. Refuted alternative: require every entry to carry a decision record and write a placeholder at close — but a placeholder is a fabricated record, whereas the close record already carries the mined why and the drain degrades cleanly without one.

### 2026-07-26 — #139 — The why is fetched from the record issue and hash-verified

With the decision record living on an approvable sub-issue, the drain's why source became a per-entry precedence: the record issue body — fetched fresh and verified against the hash stamped at close — else a committed decision record (old-contract entries drain unchanged), else the close record alone. A mismatch hard-errors and writes nothing for that entry: the drain writes permanently into the knowledge store, so a waived mismatch would file rationale for a design nobody approved; the remedy is upstream, a re-approval and re-stamp where the second approval act is visible. Refuted alternative: give the drain the same explicit waiver close has, for symmetry across the gates — rejected because it puts the softest control on the most durable write.

### 2026-07-31 — #170 — The drain reaches past the committed queue: ephemeral entries and issue recovery

With a local close's artifacts now version-ignored, the drain gained three capabilities on the same model rather than a parallel one: it discovers ephemeral entries beside committed ones, it derives an ephemeral entry's consumption from the store at the trunk instead of from a deletion it cannot perform, and — on an explicit per-entry request — it rebuilds a lost entry from the epic issue's close comment, whose stamped block carries the record reference, hash, conformance verdict, and landed range. The file-presence merge proxy was replaced for any entry absent from the trunk by range-head reachability with a merged-pull-request second test, because a local close stamps its pre-merge branch tip and a squash or rebase merge means that commit never becomes a trunk ancestor — reachability alone would report every squash-merged local epic as not-merged and train the operator to waive the gate. Refuted alternative: scan closed epic issues for undistilled close comments on every run — it would make drain health genuinely complete, seeing epics closed but never drained, which nothing sees today, but it costs an unbounded issue query per drain, adds a network failure mode, and would surface every historically-closed epic on its first run.

### 2026-08-04 — #220 — A drain can always declare a real interaction

Every surface that once let the cap justify losing an edge was rewritten. The reciprocity step now states that it never drops, demotes to prose, or compresses an interaction, and that an interaction it cannot state within the per-entry bound is two interactions to be declared as two edges — otherwise the new bound would simply relocate the old pressure one level down. The split path and the eviction of last resort both fire on own-content overflow alone, so a long neighbour list is never a reason to cut a page up. The blocking rule changed with them: the drain used to treat any printed finding as fatal, which would have made the first advisory stop a drain with nothing to fix, so it now gates on the exit status alone. Refuted alternative: keep the printed-output rule and have the checks stay silent about anything non-fatal — it needs no change here at all, but it throws away exactly the signals a reviewer wants and leaves the drain's gate a heuristic over text.

### 2026-08-11 — #228 — The behavioral diff excludes the discovery store

A discovery folder is committed, and it holds in-flight reasoning that no human gate has passed. One branch can carry that reasoning alongside the code it was reasoning about, so the drain's diff now excludes the discovery store in both single-repo and hub derivation, exactly as it already excludes the queue. Without the exclusion, ungated prose would reach concept-delta synthesis. The exclusion is load-bearing rather than tidiness: it is one of the two properties that make a committed discovery store acceptable, the other being that the store sits outside the queue where no scan can reach it. Refuted alternative: place the discovery store inside the queue, which would inherit this exclusion with no change at all — rejected because it contradicts the queue's contract that it holds only closed, drainable entries, and because the drain's scan already walks the whole queue tree.

### 2026-08-23 — #247 — Reciprocal link from verb-reachability

Mechanical reciprocity fan-out: the verb-reachability page names this drain's atlas, validator, entry-diff, drift-advisory and registry-seeding steps as now also reachable as verbs on the shared executable, alongside their standalone forms through the duplication window.

### 2026-08-27 — #257 — One invocation for the deterministic steps, in every mode

The deterministic steps stopped choosing their runner from the checkout's role: the validator, the atlas regeneration and the drift advisory now run through the single in-repo invocation whatever the mode, and the hub branch that named a copy inside the repository is gone. That branch only ever existed because a hub carried its own copy of the toolkit; once the copy was retired the branch named nothing, so removing it was the honest reading rather than repointing it. What survives as a mode-gated call is the cross-repo diff derivation, which is genuinely a hub-only capability and is now asked for as a named capability on the installed toolkit rather than as a file inside the hub — a toolkit too old to offer it reports an install to update, not a missing file. The surviving single-mode validator instruction also absorbed the stricter argument list the deleted hub branch carried, because anchors are regenerated in every mode and the weaker form would have silently dropped their validation. Refuted alternative: keep the role branch and point its hub arm at the installed toolkit, preserving the shape — but it keeps a distinction alive for tooling that no longer has anything to distinguish.

### 2026-09-02 — #414 — Concept pages are translated, and grounded from the records

Concept pages are the one surface no reviewer reads closely before it merges, so the plain-language rules had to reach them without a human proofreading step. Each page and the pull-request body are now translated and verified before the validator sees them, and this is the only stage handed source material, so an abstraction can be replaced by a clause the epic or the record already states. The fetched record body is written to a file for that reason: the grounding pointer had named a path no phase ever wrote, leaving half the source material unreachable. Refuted alternative: re-fetch the record when the translator runs, which needs no new file — it lost because it is a second read of a body already hashed at preflight, and a second chance for the two copies to disagree.

### 2026-09-05 — #263 — Reciprocal links from fix-lane and fix-razor

The drain discovered a second kind of entry and a limit on what that kind may write. Both are described here; the rules themselves live on the two pages, and nothing this page already asserted has changed. Applying, validating and committing one entry at a time was already how the drain worked, and is now essential rather than incidental: the limit compares a page against that entry's own starting point, so batching several entries into one staging pass would compare against the wrong one.

### 2026-09-06 — #442 — Concept pages are drafted plain, not translated

The drain no longer translates each page and the pull-request body before the validator reads them. It drafts them plain the first time, under the same style guide the other stages load, so the validator reads the prose that will be filed. Grounding survives as a drafting rule rather than a handoff: the epic and the resolved why file are still the only sources an abstraction may be lifted from, and the why file is still written to disk at preflight for that reason. The translation step was retired across four stages because the translator re-read each artifact and its sources on every run, and that exchange cost more tokens and more time than it saved.

### 2026-09-07 — #405 — Reciprocal link from pipeline-store-exclusion

Mechanical reciprocity fan-out: the drain's behavioural diff now withholds a named set read from one definition, rather than two hand-written paths in the command body and a matching pair in the cross-repo derivation code. A third store, the workbook, joined the set in the same change, and the drain excludes it without the command prose naming it.

### 2026-09-08 — #483 — Reciprocal link from intake-lane

Mechanical reciprocity fan-out: a third entry kind joins the two this page already names, drained with the full epic vocabulary and verified by a pull-request fingerprint check standing in for the record-hash check. Nothing this page already asserted has changed.

### 2026-09-10 — #213 — The reader's refusal ships with the writer, not with the next epic

The writer of a multi-entry range landed one epic before the reader that understands it. On the single-repository path the drain would have read one pull request's changes and silently dropped the rest, so a named refusal that blocks the entry and continues with the others shipped alongside the writer. A wrong but plausible distillation cannot be recovered from, and a blocked one can. Refuted alternative: release the writer and the reader together, so the interim guard is never needed. That is more economical, but it couples two epics into one release and makes the whole chain wait for the drain-side work.

### 2026-09-10 — #214 — An entry is chased at every repository it touched, and its diff comes from one reader

Two reporting rules that had been one came apart once a range could hold several entries. An undrained entry is now attributed to every distinct repository its range list names, in the order they first appear, rather than to whichever repository happened to be stamped first — a lead chasing an entry that shipped over several pull requests needs every place it touched, not one of them. Age stays one figure per entry, measured from the introducing commit as before. Alongside that, the drain gained a single reader, described on its own page, and the interim refusal that blocked a single-repository epic whose range named one repository twice is gone in the same release. Refuted alternative for the age figure: measure it per range entry. It would say something true about each landed change, but the report measures how long an entry has waited to be drained rather than how old the code is, and it would make one entry appear several times in a list read for what is overdue.

### 2026-09-11 — #215 — Reciprocal link removed: close-entry-migration retired

Mechanical reciprocity fan-out: entries no longer reach the drain by migration, so the edge is removed. The drain's own staged deletion is now the only shipped path that removes a committed queue entry, pinned by a guard over the tree.

### 2026-09-17 — #638 — Reciprocal link from planning-run-folder

Mechanical reciprocity fan-out: a planning draft now lives under the same gitignored scratch area this drain scans, one level deeper and carrying no close record, so the drain never lists, ages or drains it. Nothing this drain does changes.

### 2026-09-20 — #713 — The stamped range is the only diff source, and a failure to derive blocks the entry

The single-repository fallback that re-derived an entry's diff from the commit which introduced the queue entry is removed, and so is the prompt that asked the lead for a replacement base and head. The decision of 2026-07-20 that kept that scan as a fallback for a legacy entry whose range was unreachable is retired by this entry. A failure to derive an entry's diff now blocks that one entry in every mode. The drain reports the derivation step's diagnostic, leaves the entry's files untouched, and drains the rest of the run. The fallback fired on a stale or shallow checkout just as readily as on a legacy entry whose history was rewritten, and its trigger cannot tell those two causes apart. On the far more common cause it wrote a different change's diff permanently into the concept store. A blocked entry is recoverable, is never auto-deleted, and is rediscovered by the next run. A wrong concept page is not recoverable. Refuted alternative: keep the fallback and fire it only on the unreachable-revision class, which is now distinguishable. It preserves a path for the legacy entry the fallback was built for, and a competent engineer could choose it. It loses because that class still covers both causes, so the substitution stays wrong in exactly the case that makes it wrong. The same change restated the stage's own rules once each, at the step each rule governs. The three entry kinds gained one contract that every later step reads, the kind is resolved once at discovery and recorded per entry so a later step reads that resolution rather than deriving it again, and the checkpoint, the pull request body and the completion report became layouts over one run summary held in scratch. Those are document changes alone. A run over a queue whose recorded revisions are all reachable produces the same checkpoint decisions, the same pull request body and the same counts as it did before.

### 2026-09-20 — #714 — The run's shape is resolved first, and only the contracts that shape names are read

The stage stated every rule it might need in one document, and the whole document was read before the run knew which rules applied. Six exceptional paths — recovery, the close hand-off, a hub workspace, the two non-epic entry kinds, and the domain registry — moved out into separately loadable contracts, and the stage now resolves its run mode, its workspace shape, each entry's recorded kind and registry presence before naming any of them. An ordinary drain, meaning a single-repository checkout draining epic entries with no recovery, no hand-off and no registry, reads none of the six. The mechanism is described on its own page rather than here, because this page is at its word cap and the store splits a concept that no longer fits rather than growing it.

Nothing any path does has changed. Every refusal, gate, diagnostic and ordered step is the same one, in the same order, reached from the contract that now states it, and the stage's phase order and numbering are untouched so every reference a sibling stage or a concept page carries stays valid.

The six paths became five contracts. Fix and intake share one, because loading a contract loads its whole body and an all-epic queue loads neither under either shape, so splitting them would have bought a saving on a path this change was not optimising while breaking apart the single entry-kind comparison the preceding change had just consolidated. Refuted alternative: one contract per named path, which is how the work was described when it was filed. It loses because the axes the two non-epic kinds differ on are defined once across all three kinds, and two contracts cannot both own that definition.

### 2026-09-27 — #814 — Who starts a drain and what approves it moves to its own page

The drain gained an unattended run, which the close-and-distill command starts right after an approved close. Stating that here would push this page past its size cap, and a task about who starts a drain or what approves its pull request does not need the diff, the why or the page-writing rules. So the invocation invariant moved to the drain-invocation page, rewritten there as the decision record gives it, and it is struck here. Everything else on this page stays.

### 2026-10-09 — #896 — The reading list is never a drain input, and entry admission moves to its own page

An epic now carries a reading list of concept pages, so the old statement that no structured concept list exists no longer held. The distiller still infers its own mapping from the diff and the records, because a list made before the code exists guesses concept boundaries. Refuted alternative: drain the pages the list names, which would write pages the code never changed. The rewrite pushed the page's own content past the cap. The rules for which entries a drain admits are independent of how it maps a diff, so they moved to the entry-admission page, with no change to the rules.

### 2026-11-22 — #1041 — Attribute an as-built record's reasons to the run

A retroactive implement run writes and approves its own record. Decision-log entries cite only the epic, so without attribution a reason the run decided would read in the store as the lead's decision. The drain recognises an as-built record by the statement at the opening of its body and says in each entry it writes that the run decided it. Refuted alternative: mark an as-built record with a label and read the label. A label is easier for a machine to read. It lost because a label sits outside the hashed body, so it can change without changing the digest close stamps.

### 2026-12-14 — #1192 — Reciprocal link from landed-change-record

Mechanical reciprocity fan-out: a drain now records each fix or intake change on the feature its entry names. Nothing this page already asserted has changed.
