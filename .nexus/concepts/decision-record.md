---
title: "Approvable Decision Record"
aliases: ["decision record", "record sub-issue", "record approval", "needs-design gate"]
touches: ["issue-sourced-planning", "epic-approval-gate", "publishing-config-resolution", "nexus-pipeline", "committed-queue", "distiller", "record-digest", "conformance-gate", "discovery-graduation", "scope-razor", "cut-gate", "derived-filing-body", "intake-lane", "issue-kind-classification", "design-warrant", "razor-enforcement", "pinned-sources", "reading-list", "approval-brief", "removal-gate", "hld-build-input", "initiative-context", "release-template-lookup", "retroactive-implementation", "record-revision", "issue-asset-store", "criterion-id", "criterion-evidence", "owner-applied-amendment", "decision-review", "named-test-tag"]
last_updated_by: "#1409"
status: active
verification: verified
---

# Approvable Decision Record

An epic's decision record — the architectural why the design stage produces — lives as a sub-issue of the epic issue: one copy, born durable, addressable by the provenance reference form. Approval is closing that sub-issue; the timeline supplies when, and who except on an as-built record, whose prose names the run that approved it; Nexus writes no approval field anywhere.

## How It Works

The design-warrant is read from the issue graph, never remembered: a medium-or-larger complexity rollup labels the epic needs-design at filing; a no-design-needed outcome removes the label without filing anything; a hand-filed epic with neither has none. The design stage files the record as pure human prose — no frontmatter, no machine block — and swaps needs-design for in-progress, asserting existence, not approval; a re-run targets the existing sub-issue, never a second. The stage now drafts under the scope razor, labelling every invariant and every risk, and, except in the as-built mode only the retroactive implement run invokes, stops at a pre-filing checkpoint of its own — the first point in its life at which the body can be reduced before it becomes durable. A refuted alternative is offered rather than required there: no template carries a standing slot for one, and an alternative whose stated reason names no trade-off is reported to the reviewer as an observation that blocks nothing. What is filed and hashed is derived from the draft the reviewer approved, cuts included, or, for an as-built record, from the draft as the run wrote it, never from the labelled draft itself.

## Key Invariants

1. The record lives only as a sub-issue of the epic issue; no record file is written.
2. ~~Approval is the close of the record sub-issue and nothing else; actor and time come from the timeline.~~ Approval is the close of the record sub-issue and nothing else; time comes from the timeline, and so does the approver, except on an as-built record, whose body states that the retroactive implement run named by its pull request approved it, whatever account the timeline shows.
3. A record closed as not planned is withdrawn, not approved.
4. At most one record sub-issue per epic; a second candidate aborts.
5. The design-warrant is answered from the issue graph alone, never remembered state.
6. The body is pure human prose.

## Integration Points

- [issue-sourced-planning](issue-sourced-planning.md) — classified out of the story set, surfaced as a recoverable field.
- [epic-approval-gate](epic-approval-gate.md) — applies the needs-design label at filing, from the complexity rollup.
- [publishing-config-resolution](publishing-config-resolution.md) — resolves the record marker and gate labels for classification.
- [nexus-pipeline](nexus-pipeline.md) — the design stage files and revises it; gates block while unapproved.
- [committed-queue](committed-queue.md) — old-contract entries keep a committed record file until they clear.
- [distiller](distiller.md) — the drain sources an entry's why from the body, hash-verified.
- [record-digest](record-digest.md) — the canonical digest of the approved body.
- [conformance-gate](conformance-gate.md) — blocked entirely, emitting nothing, while this record is unapproved.
- [discovery-graduation](discovery-graduation.md) — writes the marked comment this stage reads as an authoritative input before it analyses.
- [scope-razor](scope-razor.md) — the rule set this stage drafts under, invoking the shared checker directly since it has no gate agent.
- [cut-gate](cut-gate.md) — the shape the pre-filing checkpoint renders: one numbered list and one typed selection.
- [removal-gate](removal-gate.md) — the checkpoint's convention: every refuted alternative and model-added invariant and risk listed ticked, a number cuts one line, and approved content is frozen.
- [derived-filing-body](derived-filing-body.md) — what is filed and hashed, derived after the checkpoint so it matches what was approved.
- [intake-lane](intake-lane.md) — never files one; a landed change's why is read from its pull request instead, hash-verified against that body rather than a record.
- [issue-kind-classification](issue-kind-classification.md) — decides whether the issue the design stage's import was handed is the epic.

- [design-warrant](design-warrant.md) — the rule that decides which epics must have one of these at all.
- [razor-enforcement](razor-enforcement.md) — this stage has no gate agent of its own, which is what settles where a shared check must live.
- [pinned-sources](pinned-sources.md) — pinned for every workbook teaching the epic when the design stage closes this record, and again when a revision re-closes it.
- [reading-list](reading-list.md) — the pages the record is designed against, and the source of its declared concept-store changes.
- [approval-brief](approval-brief.md) — the record's opening section, which places each ADDRESS risk in one group by who delivers its mitigation.
- [hld-build-input](hld-build-input.md) — reads the newest trusted HLD comment on this record, and the record stays binding over the page it links.
- [initiative-context](initiative-context.md) — read before analysing, as decisions already settled; a settled decision with no reasoning becomes an open clarification.
- [release-template-lookup](release-template-lookup.md) — supplies the template every record is drafted from; the stage stops when the lookup fails.
- [record-revision](record-revision.md) — how an approved record changes afterwards: reopen and revise before implementation, or one advisory comment from close.
- [retroactive-implementation](retroactive-implementation.md) — the only caller of the as-built mode, which files and approves a record with no gate stops.
- [issue-asset-store](issue-asset-store.md) — assets are published after the checkpoint and before filing, so the filed and hashed body already holds the references.
- [criterion-id](criterion-id.md) — the ID rules an amendment's wording must keep, which the record stage's amendment check enforces.
- [criterion-evidence](criterion-evidence.md) — each guarantee states the criteria it serves in a visible sentence, checked against the live stories before filing.
- [owner-applied-amendment](owner-applied-amendment.md) — the pre-filing checkpoint offers the epic's owner to apply the record's promised changes to the epic and its stories.
- [decision-review](decision-review.md) — reviews the record with the lead before approval and asks its author to revise it; never edits the record.
- [named-test-tag](named-test-tag.md) — a guarantee may carry a no-test statement naming UI, I/O or timing; the stage refuses any other value or position.

## Decision Log

### 2026-07-26 — #139 — The decision record becomes an approvable sub-issue

The record had no durable home — it lived in the drain buffer the distiller deletes, or latterly in an ignored scratch path — so its home moved to a sub-issue of the epic issue, with approval the native act of closing it: one copy, born durable, with the approving account and time read from the timeline instead of a Nexus-authored field. The needs-design label makes the design-warrant explicit and revisable, so a simple epic completes the pipeline with no record and no waiver, and a hand-filed epic works with no remembered state. A closed body is frozen because the hash means nothing against a moving target; revision reopens, embeds the superseded body and its hash in a dated comment, and re-closes, since the platform's edit history is not reliably retrievable by tooling. Refuted alternative: keep authoring the record as a committed file and mirror it onto an issue — durable, but it re-creates the two-copy drift issue-sourced planning removed and leaves which copy is hashed unanswerable.

### 2026-07-28 — manual — Reciprocal link from conformance-gate

Mechanical reciprocity fan-out: the conformance-gate page names this record's approval state
as what makes the gate meaningful — unapproved blocks analyze outright.

### 2026-07-28 — #157 — Close may amend a superseded record with one advisory comment

An approved record left standing after implementation refuted one of its decisions was wrong in a way nothing else corrected — the close record states the deviation but is deleted by the drain, and the epic-issue close comment is filed under the epic, not the design. Close's existing close-from-diff pass now marks the subset of deviations that supersede an approved decision and posts exactly one comment on the record sub-issue naming what the record decided, what shipped, and why; nothing marked means no comment, and silence means conformance. The comment is advisory — it gates nothing — and never edits the body, title, labels, or state, so the digest every stage stamps stays valid. Refuted alternative: reopen and revise the record from close — right for a design that changes before implementation, wrong here, since it re-litigates an approved gate after the code has shipped and invalidates the stamped digest. Refuted alternative: one comment per superseding decision — makes the comment count a function of how eventful the implementation was.

### 2026-08-11 — #228 — The design stage reads the discovery gists off the epic issue

An epic promoted from a discovery-filed stub carries the decisions that discovery resolved, in a comment that survived the stub body being rewritten. The design stage now fetches the epic issue's comments before it analyses and keeps only the ones carrying the discovery marker, so the record is designed on top of what was already settled instead of re-deriving it. The gists are an input and never a substitute: the stage still designs the epic itself, and it still checks that every story is covered. A gist that states a decision without its reasoning becomes an open clarification for the human, exactly as an unexplained decision in an imported design document does. An epic with no marked comment behaves as it did before, with no new prompt and no empty section, and the stage never edits or removes the comments it reads. Refuted alternative: route the gists through the existing design-document import, which already extracts decisions, refuted alternatives, and invariants — rejected because import treats its document as the design and replaces the architectural analysis, whereas a gist settles what to build and at what scope, and carries none of the invariants the conformance gate later checks against. Refuted alternative: read every comment on the epic issue and let the architect judge which ones carry decisions — it would also capture decisions recorded outside any command, which is a real gap, but an epic issue accumulates ordinary discussion and feeding all of it degrades the input.


### 2026-09-04 — #284 — A checkpoint before filing, and a refuted alternative that is offered rather than required

The stage had no point at which a body could be reduced: its approval gate ran after the sub-issue was already filed and offered only approve-now or leave-open, so the only ways to remove a decision after drafting were an edit to a published body or a reopen. A pre-filing checkpoint now sits ahead of every path that creates or updates the record, including revision, and the body is derived from what the reviewer approved rather than from the labelled draft — which matters more here than anywhere, since the body is the artifact the record hash is taken over and a surviving label would report a design that did not change as changed. The template's standing refuted-alternative slot was removed rather than re-worded, because a fixed line with permission-to-omit in an adjacent comment is the same shape as a personas heading with a deviations-only rule beside it, and it produces the same outcome: the slot gets filled. Viability is judged by the stage formatting the record rather than the architect who wrote it, since a model asked to judge its own additions answers in its own favour. Refuted alternative: label refuted alternatives with the same two-valued provenance vocabulary the invariants carry — it lost because an alternative is the model's own by construction, so the label would discriminate nothing.

### 2026-09-08 — #483 — Reciprocal link from intake-lane

Mechanical reciprocity fan-out: the intake-lane page names this record as the approval an epic entry files that its own entries never do, reading the why from a merged pull request's body instead and hash-verifying against that body rather than a record.

### 2026-09-10 — #211 — Reciprocal link from issue-kind-classification

Mechanical reciprocity fan-out: importing a design doc names an epic issue, and the check that the named issue really is an epic now reads the repository's declared marker instead of the issue graph's shape. The previous check refused any issue that had a parent, which refused every genuine epic in a repository that files its epics under an initiative. An unmarked issue still resolves unless it is a sub-issue of something, so a repository that labels nothing is unaffected.

### 2026-09-13 — #576 — Reciprocal link from design-warrant

The needs-design label that demands a decision record follows from the epic's complexity rollup, which is now checked against the stories actually filed.

### 2026-09-13 — #594 — Reciprocal link from issue-asset-store

The asset store declares an interaction with this concept, so the edge is mirrored here. No behaviour of this concept changed; follow the link for what the store does.

### 2026-09-17 — #459 — Reciprocal link from pinned-sources

Closing the record inside the design stage now also pins the lesson sources of every workbook slice the learner builds in the epic. A re-close after a revision runs the same step. A record closed directly on the issue pins nothing by itself; the lead runs the pinning step by hand before the epic is taught.

### 2026-10-09 — #896 — The record always says which concept pages were read

Stories required a positive statement both when no page was read and when no page changes. The existing Concept-store changes heading now always appears and opens with the pages-read sentence. Keeping the heading means every reader and every adopter's seeded template keeps working. Refuted alternative: a new section for pages read, which would force each adopter to reseed their template.

### 2026-10-16 — #934 — Reciprocal link from approval-brief

Mechanical reciprocity fan-out: the approval-brief page describes the record's opening section. It now lists an ADDRESS risk that another epic delivers, whose gap the owner accepts, under its own group instead of Before implementation. A revision rebuilds the brief under that rule and changes no decision by moving a risk.

### 2026-10-18 — #722 — The checkpoint shows the invariants and risks the model added

The stage labelled every invariant and every risk and then stripped the labels before filing, while its checkpoint showed only the refuted alternatives. So the labelling on invariants and risks reached no human. The pre-filing checkpoint now lists them too, built by the shared checker from the labelled draft, and removal-gate describes that list. Refuted alternative: have the architect return a separate list of what it inferred, beside its prose. That reads more directly, but it is a second statement of what the model added, and it could disagree with the labels the citation check enforces.

### 2026-11-04 — #987 — The checkpoint list shows what each decision chose beside what it rejected

The pre-filing checkpoint listed only the refuted alternatives, so a reviewer saw the losers without the winner and had to open the draft to weigh them. Under each decision heading the list now prints a line stating what the decision chose, and each refuted alternative starts with the word rejected. A decision that states no chosen option gets no such line. The stage must paste the whole list and not a shortened copy, because a shortened copy drops the line the reviewer needs.

### 2026-11-05 — #971 — Reciprocal link from hld-build-input

Mechanical reciprocity fan-out: the unattended implement command now reads the newest trusted HLD comment on an approved record and builds from its page. The record body is unchanged, and the record binds wherever the page disagrees with it.

### 2026-11-09 — #850 — Reciprocal link from initiative-context

Mechanical reciprocity fan-out: the design stage now reads an initiative's kept context before analysing, the way it reads a discovery's marked comment, and states each settled decision with its reasoning. The epic wins a disagreement, and the record names the departure.

### 2026-11-14 — #1028 — Reciprocal link from release-template-lookup

Mechanical reciprocity fan-out. The decision-record stage now drafts from the template the installed release returns, the old-format one for a revision of an old-format record, and stops when the lookup fails or returns nothing. Its checks for a stale repository copy are gone. Nothing about the record's own life as a sub-issue changed.

### 2026-11-22 — #1041 — Add an as-built mode chosen only by naming the run's pull request

The stage gains an as-built mode that the retroactive implement run selects with a switch naming its pull request. In that mode the stage answers its own clarifications from what was built, writes that a reason was not recorded where the run left none, skips the pre-filing checkpoint, and files and closes the record. The record opens by stating that the run decided and approved it. A draft with anything only the owner can accept is not filed. Run by hand, the stage stops at every gate as before. The close is recorded under the lead's account, because the run has none, so the opening statement is the only honest attribution. Refuted alternative: detect a headless run and answer the gates automatically. It needs no new switch. It lost because it silently changes the stage for anyone running it headless for another reason, and the record would carry no link to a run. The change took the page's own content over its word cap, so how an approved record changes afterwards moved to record-revision: reopen-and-revise, close's advisory comment, and the invariant that governs both. A task that files or approves a record does not need those rules, and a task that revises or amends one does not need the drafting and checkpoint rules.

### 2026-12-11 — #1149 — Reciprocal link from issue-artifact-assets

Mechanical reciprocity fan-out: the asset store is retired, so its edge is removed, and issue-artifact-assets declares the interaction that replaces it. Nothing else about this concept changed.

### 2026-12-13 — #1095 — Reciprocal link from criterion-id

A record that amends a story must keep, add or strike out criterion IDs by fixed rules, so a reader of this page learns where those rules are stated.

### 2026-12-14 — #1096 — Reciprocal link from criterion-evidence

When an epic's criteria carry IDs, every guarantee of a new record ends with a visible sentence naming the criteria it serves, or saying it serves none. Filing stops on a missing, malformed or dead citation. The body is still pure human prose.

### 2026-12-14 — #1188 — Reciprocal link from owner-applied-amendment

The design stage's checkpoint can now apply a record's promised changes to the epic and its stories for the epic's owner, so a reader of this page learns where that edit is described.

### 2026-12-18 — #1237 — Reciprocal link from decision-review

The decision-review skill now reviews this page's subject, so the link is mirrored here.

### 2026-12-20 — #1272 — Reciprocal link from named-test-tag

A guarantee may now state inside its own sentence that it needs no named test because it is about UI, I/O or timing behaviour. The lead sees that statement before approval, and the stage refuses any other value or position. Implement and analyze read it through the same record reader.

### 2026-12-29 — #1409 — Reciprocal link from issue-asset-store

Mechanical reciprocity fan-out: issue artifacts are retired and their edge is removed, and the restored asset store declares the interaction that replaces it. The stage publishes after its two text checks, so a failed check leaves nothing in the store. Nothing else about this concept changed.
