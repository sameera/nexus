---
title: "Epic Approval Gate"
aliases: ["approval digest gate", "epic filing gate", "decision-grade digest", "offer list at the digest", "waits on line"]
touches: ["nexus-pipeline", "story-as-unit", "issue-sourced-planning", "publishing-config-resolution", "decision-record", "backlog-stub", "discovery-graduation", "prose-translation", "scope-razor", "cut-gate", "derived-filing-body", "addition-gate", "draft-ordering-block", "set-closure-check", "design-warrant", "citation-check", "razor-enforcement", "planning-run-folder", "reading-list", "approved-set-filing", "stub-promotion", "issue-asset-store", "criterion-id", "stage-eval-trial", "eval-gate-script", "epic-regression-suite", "epic-target-suite", "finish-offer", "right-size-gate", "epic-feature-rule"]
last_updated_by: "#1430"
status: active
verification: verified
---

# Epic Approval Gate

The epic stage files the epic and its story issues together, gated by a single decision-grade digest the human approves. The digest, not the epic document, is the read surface at the gate, and it waits until the lead has settled each open question. What a plain approval files is the smallest usable version.

## How It Works

The epic stage takes a capability description directly, with no separate brief. It presents a digest of a right-sized epic: the feature line, the epic prose, the stories as sized one-liners with what each waits on, the assumptions and out-of-scope boundary, and the reading list of concept pages with the reason each was proposed. When the source names no feature, it is asked once, where filing first needs it: in the approval stop, or straight after the stubs choice.

The epic gate checks the draft first and runs the scope razor's checker. A critical or high finding stops the digest until it is fixed. An unresolved clarification is classed decision-required, outside the four severities. The lead answers it or proceeds with it before the digest.

The digest carries one numbered checklist and offers approve and revise. Approval is the single forcing function. A plain approve files the set as ticked. Numbers typed after approve flip those lines, so one answer both adds stories and keeps back removals. A refused answer files nothing and returns to the choice.

The gate reads the drafted wording, with no translation step before it. Each story body is a verbatim transcription of the derived filing body, not of the labelled draft; only the reference rewrite to an issue number may change a body afterwards. On approval, the stage files the approved set as described in approved-set-filing.

## Key Invariants

1. The epic and its story issues are filed together for the approved set, gated by one approval.
2. The decision-grade digest, not the epic document, is the read surface at the gate.
3. Open questions and a blocking razor finding each stop the digest before filing.
4. An open question is settled once in a session, also when the epic gate reports it again after the approval.
5. The epic stage takes intent directly; no separate brief is a precondition.
6. The stage acts on every finding as the epic gate classes it.
7. Numbers typed without approve are not an approval.

## Integration Points

- [nexus-pipeline](nexus-pipeline.md) — where planning is gated and filed.
- [story-as-unit](story-as-unit.md) — the unit the gate files one issue per.
- [issue-sourced-planning](issue-sourced-planning.md) — the model this gate files into: issues, not a committed file.
- [publishing-config-resolution](publishing-config-resolution.md) — decides the repository, classification, and project for every issue this gate files.
- [decision-record](decision-record.md) — filing applies its needs-design label from the complexity rollup.
- [backlog-stub](backlog-stub.md) — what asked-for scope left unticked becomes, and what a promotion re-enters this gate as.
- [discovery-graduation](discovery-graduation.md) — the entry mode consuming a finished discovery, which files through this stage's existing paths.
- [prose-translation](prose-translation.md) — translates the epic before the digest, so the gate approves the wording that is filed.
- [scope-razor](scope-razor.md) — the rule set the draft is written under, whose checker this gate runs before any digest is rendered.
- [addition-gate](addition-gate.md) — the convention this gate renders: a plain approval files the smallest usable version, and everything else is offered.
- [draft-ordering-block](draft-ordering-block.md) — the graph the digest shows each story's blockers from, and that filing walks to sequence the issues.
- [set-closure-check](set-closure-check.md) — blocks a set that cannot run, at drafting time and again over the set this gate assembled.
- [design-warrant](design-warrant.md) — the rollup rule this gate declares the needs-design label from.
- [cut-gate](cut-gate.md) — the shape behind the digest's checklist and its one typed selection, which follows the word approve.
- [derived-filing-body](derived-filing-body.md) — what every issue this gate files is filed from, asserted clean beforehand.

- [citation-check](citation-check.md) — the evidence rule behind every `asked` label this gate renders and checks.
- [razor-enforcement](razor-enforcement.md) — the shared checker this gate invokes, and the source of the observations its digest carries.
- [planning-run-folder](planning-run-folder.md) — where the draft lives, and the path this gate reports beside its digest.
- [reading-list](reading-list.md) — its proposed pages appear in the digest's selection, and the approved list is filed with the epic.
- [approved-set-filing](approved-set-filing.md) — what approval files and in what order; split from this page.
- [stub-promotion](stub-promotion.md) — how a planned stub re-enters this gate.
- [issue-asset-store](issue-asset-store.md) — the digest names the files to publish, the store and who can see it; nothing is published before approval.
- [criterion-id](criterion-id.md) — files every story with criterion IDs already in its text, so the approved story body never changes to add one.
- [stage-eval-trial](stage-eval-trial.md) — the first eval task runs this stage in intent mode and approves the digest as drafted, with no person present.
- [eval-gate-script](eval-gate-script.md) — a gate script answers this gate's approval stop by its fixed option labels; with no approval answer, a trial creates no issue.
- [epic-regression-suite](epic-regression-suite.md) — ten tasks approve, decline or resume at this gate or stop before it, and check that nothing is filed before its answer.
- [epic-target-suite](epic-target-suite.md) — two of its tasks answer at this gate; one approves and names line numbers in a single typed answer.
- [finish-offer](finish-offer.md) — offers an unfiled draft back to this gate; a partly filed run is finished without a second approval.
- [right-size-gate](right-size-gate.md) — sizes the epic before the draft exists; its growth notice and story count warning appear in this digest.
- [epic-feature-rule](epic-feature-rule.md) — where features are issues, a promoted stub or a discovery with no feature is asked here, before the filers would refuse it.

## Decision Log

### 2026-06-29 — bootstrap — 0010: file epic and stories at one approval digest

Folded story-issue filing into the epic stage behind a single decision-grade digest, replacing a separate decomposition stage and reducing what the human reads at the gate. The considered alternative — keeping a distinct stage to sequence and file stories, or filing one document per story — was rejected: the extra stage was a consumer-less hop, and per-story files fragmented the single epic artifact for no gain the digest does not already deliver.

### 2026-06-28 — bootstrap — 0008: direct intent and stub decomposition

Dropped the feature-brief precondition so the stage takes intent directly, and made oversized scope emit backlog stubs instead of full epics. The considered alternative — generating a full epic per oversized branch up front — was rejected as the multi-epic over-generation the razor forbids; stubs defer the heavy artifact until a branch is actually promoted.

### 2026-07-22 — #114 — Filing commits nothing at planning; issue-first and idempotent

The gate still files the epic and its story issues at one approval, but now commits nothing to the queue at planning — the draft and working notes stay in session scratch, so no planning-time file can drift from the issues that are the source of truth. Filing is issue-first (the epic issue before any story child, the stories created as its children) and idempotent (a re-run reuses an epic issue already filed in the session draft rather than creating a second). I re-verified the page against the shipped stage: it still takes intent directly, gates on the digest, and writes the feature navigation index, so this flips the page from unverified to verified. Refuted alternative: keep committing the epic document at planning as before — one fewer moving part, but it re-creates the committed copy that drifts from the issue humans edit, the exact drift issue-sourced planning removes.

### 2026-07-24 — #121 — Filing targets are resolved per issue kind, not assumed to be the current repo

Where an issue lands became a resolved decision rather than an implicit one, and the epic and the stories resolve it separately. Separate targeting is what expresses the real shape of a multi-repo product — epics are cross-cutting planning artifacts while stories belong beside the code — and it is the only form that handles a repo with no primary code repo of its own, which files its epic into the hub. Resolving the target also fixes a concrete asymmetry: filing honoured a configured target while close ignored it and always acted on the repo it ran in, so an epic filed elsewhere could not be closed. The epic's fallback label became epic-specific in the same pass, made safe by upserting the label before applying it, since the previous generic label neither classified the issue as an epic nor matched what the sibling story path applied. Refuted alternative: one target for both the epic and its stories — simpler to declare and one fewer key, but it cannot express epics in the hub with stories in the code repo, and it strands the no-code-repo case entirely.

### 2026-07-26 — #139 — Filing declares the design-warrant on the epic issue

Whether an epic warrants a decision record is now decided once, at filing, from the epic's own complexity rollup — medium or larger gets the needs-design label — and lives on the issue where the lead can edit it, so every downstream stage answers "should this epic have a record" from the issue graph with no remembered state, and a hand-filed epic without the label is simply an epic without a record. Small and extra-small are both exempt, since the stated threshold is medium-or-larger; an absent or unrecognized rollup errs toward needing design rather than silently skipping the gate. Refuted alternative: derive the need from the epic's embedded machine metadata — absent on hand-filed epics and not editable in the issue interface, exactly where the label form works for free.

### 2026-08-02 — #185 — Oversized scope files stub issues, and a promotion re-enters by issue number

The oversized path stopped writing markdown blocks into a per-feature file and now files one epic issue per functional goal, marked unplanned — so the gate's consent covers an irreversible platform write rather than a local append, and the choice text at the gate says so. Retiring the file also retires the slug those blocks were addressed by: a promotion re-enters this gate by issue number alone, and because a stub is filed as an epic it is the same kind of object this gate produces. That is what forces the operation to be stated rather than inferred — a bare number always means plan this epic and is legal only while the unplanned label is present, loading an already-planned epic is selected by its own flag, and anything else is a capability description. The gate keeps writing no feature navigation index on this path, because a stub writes nothing to the tree at all. Refuted alternative: infer the operation from whether the unplanned label is present and drop the flag entirely — one fewer input to learn, but the same command would then silently do two different things depending on a label a third party can remove, and the two operations differ in consequence.

### 2026-08-11 — #228 — A sharpness test and a discovery entry mode, both inside existing phases

The epic stage changed in two ways, and neither adds a phase. Its right-size phase now tests whether an intent's functional goals can be stated before it measures their size, and stops an underspecified intent with a referral to discovery rather than filing work-shaped stubs. A third entry mode consumes a finished discovery: it treats the discovery document as the intent, skips the sharpness test, and runs the right-size gate unchanged. Both behaviours are described on their own pages rather than here, because this page is already near its capacity and the store splits a concept that no longer fits rather than growing it. Filing itself is untouched. The stubs a discovery produces go through the same batch path under the same contract, and a sharp, right-sized intent sees exactly the run it saw before. Refuted alternative: describe the sharpness test and the discovery entry mode inline on this page — rejected on the same grounds the taxonomy behaviours were split out, and because each of the two is asked about on its own.

### 2026-09-02 — #414 — The approved wording is the filed wording

Translating the epic before the digest means the gate and the filed issues read the same words, rather than the reviewer approving one draft and a later phase writing another. Nothing in the filing phase had previously stopped a run re-drafting a story body after the gate, so a sentence rewritten there would have reached the issue both untranslated and unapproved. Refuted alternative: translate each story file separately after writing it, which keeps every issue body in plain language on its own — it lost because it spends a translator run per story and reopens wording the gate already approved.

### 2026-09-04 — #284 — The digest gained a scope axis, a cut list, and a derived body

The gate had one pre-filing safeguard, and open questions were it: nothing asked whether the lead had requested the scope being filed as binding acceptance criteria. The gate now runs the scope razor's checker before the digest is rendered, so a draft breaking a counted limit or citing a fragment that is not in the source text never reaches the reviewer at all, and the one razor rule that is a judgment rather than a count is carried into the digest as an observation the reviewer decides. The digest itself gained a numbered cut list and a third action, because showing a reviewer the model's additions is pointless while deleting them costs a hand-edit and a re-run. Filing changed shape with it: the labelled draft is the reviewer's drill-down and the run's record of what was filed, while everything that reaches the tracker is filed from a body derived from it. Refuted alternative: let the drafting phase strip its own labels before the digest, which needs no second file — it lost because the digest's cut list is built from those labels and the record of the filed issue number would then live on a file rebuilt every run.

### 2026-09-06 — #442 — The gate reads the drafted wording, with no translation step before it

The epic is no longer translated between drafting and the digest. The stage writes plain prose the first time, so the wording the gate approves is the wording the draft already carries, and each story body stays a verbatim transcription of the derived filing body. The property the translation step protected is unchanged: the reviewer approves the words that reach the tracker. The step was retired across four drafting stages because the translator re-read each artifact and its sources on every run, and that exchange cost more tokens and more time than it saved.

### 2026-09-13 — #576 — The gate offers scope instead of banking it, and files the smallest usable version

Approving cost one keystroke and cutting cost reading a numbered list, so the reviewer who was tired or merely trusting shipped scope nobody asked for. The default now files the smallest usable version and offers the rest, and the reviewer's one typed selection adds stories as well as keeping back removals. Two supporting changes make that default trustworthy. The dependency graph moved into the draft, so the digest shows what each story waits on at the moment the reviewer is deciding, and filing walks that same block instead of deriving an order nobody approved. The smallest usable version became a checked set rather than a line of prose. Asked-for scope the reviewer does not take is deferred as one epic stub rather than dropped, so declining costs nothing and forgets nothing, while model-added scope nobody took is discarded. The design-warrant rule moved to its own page when this one reached its own-content capacity; this gate still declares the warrant at filing.

### 2026-09-13 — #594 — Reciprocal link from issue-asset-store

The asset store declares an interaction with this concept, so the edge is mirrored here. No behaviour of this concept changed; follow the link for what the store does.

### 2026-09-17 — #638 — The draft moves into the checkout's own scratch folder

The draft used to live in the harness's session scratch, outside the checkout, so a reviewer stopped at the gate had no practical way to open a full story before deciding. It now lives in the run's own folder under the repository's gitignored scratch area, and the digest names that folder's path beside it. See [planning-run-folder](planning-run-folder.md) for the folder's own rules.

### 2026-09-20 — #711 — The gate lists every story in one pre-ticked checklist

The old gate made the reviewer compare two overlapping sets: the stories the draft listed, then a second list saying which of them a plain approval files. A number meant add under one heading and delete under another, and a story could not be dropped at the gate at all. The gate now shows one numbered list. A tick marks what a plain approval files, and a number flips the line it names. The reviewer reads the filed set directly and can drop a story without revising and re-running. Refuted alternative: a take-everything action. It was refused because it restores the cheap route to maximal scope that the addition gate removed. The ticks are written in the markdown, not in a checkbox control, because the question widget cannot arrive pre-ticked and an untouched box would read as drop it.

### 2026-10-09 — #896 — The digest shows the reading list, and filing the approved set moves to its own page

The digest now carries the reading list as a group in the numbered selection. Proposed pages are ticked with the reason each was proposed, and pages beyond seven are unticked. One typed selection flips pages and stories together. Refuted alternative: show the list as plain text and take changes as free text, which accepts unchecked page names at the one gate that files irreversibly. The addition pushed the page's own content past the cap. What approval files, and in what order, is separable from the digest the reviewer reads, so it moved to the approved-set-filing page, with no change to the rules.

### 2026-10-10 — #705 — The decomposition consent offers the filing under an initiative or flat

When oversized scope splits into two or more goals, the consent choice now offers the filing option twice: under an initiative, or flat. The objective, the execution order and each reach statement are shown before the lead chooses, and the lead accepts or declines them as one unit. The objective is always proposed on this path, because the decomposition splits one capability the lead already described. Neither version is marked as recommended, because this gate is the only place the lead can reject the model's reading of the set. A promoted stub re-enters this gate through stub-promotion, now its own page. Refuted alternative: keep the existing options and add a separate objective question in the same prompt. It lost because the objective question means nothing when the lead files one full epic, and two independent answers can combine into a state the gate then has to explain.

### 2026-11-09 — #850 — Reciprocal link from initiative-context

Mechanical reciprocity fan-out: the consent choice that proposes an initiative now also shows the split reasoning, the deferred scope, the context summary and any attached plan's name, because the kept context may hold only text the lead saw.

### 2026-12-11 — #1149 — Reciprocal link from issue-artifact-assets

Mechanical reciprocity fan-out: the asset store is retired, so its edge is removed, and issue-artifact-assets declares the interaction that replaces it. Nothing else about this concept changed.

### 2026-12-13 — #1095 — Reciprocal link from criterion-id

Criterion IDs are assigned when the epic is filed and stay in each story's text, so a reader of this gate learns where a story's criterion IDs come from and that no story body changes after approval to add one.

### 2026-12-19 — #1261 — The feature is asked where filing needs it, not before drafting

The stage used to stop before drafting to ask which feature the epic belongs under. Sizing, drafting, the reading list and the epic gate never read the feature, so the lead was stopped early for an answer only filing needs. For a single epic the feature question is now a second question in the approval stop, so a scope sized M or smaller reaches its first stop with the draft ready. On the oversized path it comes straight after the stubs choice, before any stub is filed. Consent to a new feature issue moves with the question, in each option's description. A draft left by an older version offers its recorded feature as the default.

### 2026-12-20 — #1281 — Reciprocal links from stage-eval-trial and eval-gate-script

Mechanical reciprocity fan-out. The first eval task runs the epic stage in intent mode and approves its digest as drafted, with no person present. Its gate script answers the approval stop by the gate's fixed option labels, and a trial whose script omits the approval answer stops with no issue created. Nothing about this gate's own behaviour changed.

### 2026-12-24 — #1291 — Reciprocal link from epic-regression-suite

Mechanical reciprocity fan-out. The regression suite runs the epic stage through its entry modes and refusal paths, and fails a task whose stage files an issue before the approval answer. Nothing about this page's own behaviour changed.

### 2026-12-26 — #1292 — Reciprocal link from epic-target-suite

Mechanical reciprocity fan-out. Two target tasks answer at this gate, and one gives an approval with changes as a single typed answer. Nothing about this gate's own behaviour changed.

### 2026-12-29 — #1310 — Reciprocal link from finish-offer

Mechanical reciprocity fan-out. The finish-offer page names this page because an unfiled draft resumes at this gate, while a partly filed run is finished on the lead's answer without a second approval. Nothing this page already states has changed.

### 2026-12-29 — #1409 — Reciprocal link from issue-asset-store

Mechanical reciprocity fan-out: issue artifacts are retired and their edge is removed, and the restored asset store declares the interaction that replaces it. The digest names the store, its visibility and how HTML pages will be linked. Nothing else about this concept changed.

### 2026-12-31 — #1285 — One typed approval, and the epic gate alone classes an open question

The digest offered approve, approve with changes and revise, then took the numbers in a second answer. A choice cannot carry numbers, so a third choice always needed that second answer. The lead now types the numbers after approve. The text goes unchanged to the filing command, which refuses anything that is not a line number and names it. The accepted cost is that the old form is refused and must be typed again. Refuted alternative: also accept the old wording and connecting words. The stage would then interpret text at a gate that files issues.

The epic gate reported an unresolved clarification as high, and the stage then ignored that severity, so two rules disagreed. The gate now has a class of its own for it, and the stage has one rule for the whole report. The gate runs again after an approval that changed the set, so a question the lead chose to proceed with is not asked again. The accepted cost is that a reader who runs the epic gate alone and reads only the severities can miss an open question. Refuted alternative: a medium finding, which says nothing about who must act.

Sizing and the choices for oversized scope moved to [right-size-gate](right-size-gate.md), with the edges that belong to them.

### 2026-12-31 — #1430 — A promoted stub or a discovery with no feature is asked for one

Stubs without a feature exist and are not repaired. The stage treated a promoted one as already having a feature, so with the new refusal the lead would approve a draft and then be refused. The question is the one a typed intent already gets, at the same point. For a stub or a discovery it is asked only where features are issues. A source that gives only a feature path keeps that path as the answer. Refuted alternative: refuse such a stub at the start and have the lead edit its issue. It needs less text, but the stage already has the question.
