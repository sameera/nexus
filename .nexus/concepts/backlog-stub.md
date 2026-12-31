---
title: "Epic Stub"
aliases: ["epic stub", "backlog stub", "unplanned epic", "stub decomposition", "unplanned label", "needs-refinement label", "cross-feature backlog", "deferred scope filing", "deferral stub", "deferral floor", "deferred line"]
touches: ["epic-approval-gate", "publishing-config-resolution", "issue-sourced-planning", "durable-close-record", "discovery-graduation", "fog-referral-gate", "resumable-batch-filing", "epic-issue-filing", "addition-gate", "initiative", "stub-promotion", "filing-preflight", "feature-issue-migration", "intake-approval-gate", "epic-draft-filing", "right-size-gate", "epic-feature-rule", "decision-review"]
last_updated_by: "#1430"
status: active
verification: verified
---

# Epic Stub

An epic stub is an epic identified but not yet planned — an epic issue carrying the repository's declared epic classification plus exactly one label denoting that unplanned state. Planning populates that same issue in place, so the number scope is deferred under is the number it ships under. The whole cross-feature backlog is therefore one query, and excluding unplanned work one negated filter.

## How It Works

Five writers create stubs: the epic stage when scope exceeds one epic, the approval gate when the reviewer declines asked-for scope, the close stage when it defers, the intake gate for each kept follow-up, and the decision review when the lead approves a new one. All author transient work-items and file them through the one batch filing path, which takes its canonical classification from the caller instead of stamping everything a story. That path upserts every label it will apply before creating anything, and a label it can neither create nor find stops the run with nothing created. A stub is never a sub-issue of an epic, because the close gate that blocks on open sub-issues has no exemptions and would deadlock on a stub it just filed. Its link to the epic that spawned it is a body mention. A stub of a decomposition the lead accepted as one objective is a sub-issue of that decomposition's initiative, which sits above the epic and is never read by close. Feature, estimate, candidate stories and provenance live in the body, never in labels. Where features are issues, the filers refuse a stub whose body names no feature issue. Planning a stub is stub promotion, which fills in this same issue.

## Key Invariants

1. A stub is an epic issue carrying the declared epic classification; no third kind of issue exists.
2. Exactly one label denotes the unplanned state; feature, estimate, candidate stories, provenance and a deferral's story count are body content. A run planning a one-story deferral defers nothing further.
3. The issue number is a stub's only identifier; no second lookup key is recorded or accepted as input.
4. A stub is a sub-issue only of an initiative, and no stub enters an epic's sub-issue set.
5. Because a stub is an epic, every query enumerating epics for planned work carries the one negated filter, and every stage reconstructing an epic refuses an unplanned one by name.

## Integration Points

- [epic-approval-gate](epic-approval-gate.md) — defers asked-for scope left unticked as a stub, and is re-entered by a promoted one.
- [addition-gate](addition-gate.md) — the convention whose declined asked-for stories become one deferral stub here.
- [publishing-config-resolution](publishing-config-resolution.md) — supplies the unplanned label and the classification the batch filing path stamps, as resolved keys rather than hard-coded values.
- [issue-sourced-planning](issue-sourced-planning.md) — its resolver refuses an unplanned epic by name instead of emitting one whose story set is empty.
- [durable-close-record](durable-close-record.md) — carries the numbers deferred scope was filed under, so the stubs are filed before that comment is composed.
- [discovery-graduation](discovery-graduation.md) — files stubs from a finished discovery through this same contract, adding the decisions each goal hangs on.
- [fog-referral-gate](fog-referral-gate.md) — separates fog from oversized scope, so only scope that is big but clear reaches this decomposition path.
- [resumable-batch-filing](resumable-batch-filing.md) — the one batch path every stub writer files through, whose preflight refuses a parented stub before anything is created.
- [epic-issue-filing](epic-issue-filing.md) — the single-issue path a promotion runs through, checking and clearing the unplanned marker this page names.
- [initiative](initiative.md) — the one parent a stub may have, filed when the lead accepts that a decomposition's stubs serve one objective.
- [stub-promotion](stub-promotion.md) — plans a stub in place on the issue it was filed under, split from this page.
- [filing-preflight](filing-preflight.md) — refuses a batch in which a stub names any parent other than an initiative.
- [feature-issue-migration](feature-issue-migration.md) — each existing stub, and each stub close files, names its epic's feature issue in its Meta section.
- [intake-approval-gate](intake-approval-gate.md) — files a landed change's kept follow-ups here, through the same batch path a close already uses.
- [epic-draft-filing](epic-draft-filing.md) — files the approval gate's deferral stub by code, in this same shape and after every story exists.
- [right-size-gate](right-size-gate.md) — splits oversized scope into these stubs, one per functional goal.
- [epic-feature-rule](epic-feature-rule.md) — refuses a stub that names no feature issue, whichever stage wrote it.
- [decision-review](decision-review.md) — files a new stub here when the lead approves one during a record review.

## Decision Log

### 2026-08-02 — #185 — A stub is an epic born unplanned, and its number survives promotion

Deferred and oversized scope stopped being markdown blocks in per-feature committed files and became epic issues marked unplanned, because a stub already is an epic — a functional goal sized at or below the epic ceiling, destined to become exactly one epic. Modelling it as its own kind would force every consumer to learn a third species and would answer the classification question twice, once per classification mode, where no suitable issue type exists and none can be minted without organisation-level administration. The identity consequence is the load-bearing one: because promotion populates the issue in place rather than creating a successor, every reference written when the scope was deferred — a dependency edge between siblings, a mention from the epic that spawned it, a line in a sequencing table — stays valid for the life of the work instead of being orphaned the moment the stub is promoted. Retiring the per-feature files collapses the backlog to one query and its exclusion to one negated filter; carrying that negation on every epic-enumerating query is the accepted price of the durable identity, named here rather than discovered later as a defect. Refuted alternative: a distinct backlog kind with its own label and its own issue type — it reads cleanly in a triage list and keeps unplanned work out of the epic query by construction, but the issue type cannot be created where the organisation has not defined one, so that mode degrades to filing stubs unmarked, and it forces a second identity at promotion, orphaning every reference to the first. Refuted alternative: create the epic fresh and close the stub as completed naming its successor — needs no change to the filing path, but it reintroduces an identity hop on every promotion and leaves a permanent trail of closed placeholders every reader and every dependency edge must indirect through.

### 2026-08-06 — manual — Three interactions the cap had suppressed become declared edges

When this page was distilled, three real interactions were left as prose rather than declared as edges: the resolver that supplies the unplanned label and the stub classification, the epic resolver that refuses an unplanned epic by name, and the durable close comment that names the numbers deferred scope was filed under. None of the three was a judgement about the concept. Each neighbour sat within two words of the body cap, a reciprocal bullet cost more than the headroom, and compressing still-true content on a neighbour to make room is not a legal move — so the drain dropped the edges and recorded them in prose, flagging the loss for review. Epic #220 re-cut the cap to measure a page's own content and to bound the neighbour list per entry, which removed the constraint entirely: the fan-out can no longer fail, and a real interaction is always declarable. The three edges are declared here by hand, since both epics had already drained and there was no queue entry left to carry them. Refuted alternative: leave the relationships as prose and let the next drain touching one of the four pages declare them — it keeps the store single-writer, but it makes blast-radius retrieval on this page wrong for as long as no such drain happens, which is exactly the silent degradation the flag was raised about.

### 2026-08-11 — #228 — A discovery-filed stub is an ordinary stub carrying its decisions

Graduating a discovery files one stub per functional goal through the same batch path, with the same classification, the same unplanned label, and the same body meta every decomposition stub carries, so nothing here learns a second stub shape. What a discovery adds is content rather than contract: each stub body gains the resolved decisions its goal hangs on, in full, and the same text is posted once more as a marked comment. Promotion stays exactly as it was, rewriting the body on the issue the stub was filed under, and it neither reads nor moves that comment. The referral gate is what keeps this path honest, because only scope that is big but clear now decomposes here, while scope nobody can yet state goes to discovery first. Refuted alternative: give a discovery-produced stub its own shape or its own marker so it is recognisable in the backlog — rejected because a second shape would be a third copy of the stub contract, which is exactly what routing graduation through the existing path removes.

### 2026-08-29 — #353 — Reciprocal link from resumable-batch-filing

Mechanical reciprocity fan-out: the resumable-batch-filing page names this page's stub contract as what its preflight enforces — a work item marked unplanned that also asks for a parent refuses the whole batch, which is the never-a-sub-issue rule stopping a stub that would deadlock the stage that filed it.

### 2026-08-30 — #352 — Reciprocal link from epic-issue-filing

Mechanical reciprocity fan-out: the epic-issue-filing page names this page's unplanned marker as the one it checks before writing and clears on promotion, refusing the operation before any write when the marker is already gone.

### 2026-09-07 — #466 — Renamed "backlog stub" to "epic stub", and its label to needs-refinement

The term "backlog stub" collided with "the product backlog" — the general list of everything not yet done — so a reader could not tell from the label alone whether an issue meant this specific unplanned-epic marker or the everyday sense. Renamed to "epic stub", and the live label from backlog to needs-refinement, the standard term for the ceremony that turns a raw item into a sized one — exactly what promotion does. The label was renamed in place, not deleted and recreated, so every issue that already carried it keeps it under the new name with no per-issue relabeling. Refuted alternative: not-planned or unplanned — both were considered and set aside, since these epics are genuinely on the roadmap; they have simply not been refined yet.

### 2026-09-08 — #483 — Reciprocal link from intake-lane

Mechanical reciprocity fan-out: the intake lane files a landed change's kept follow-ups through this same batch contract, unchanged, after its own approval gate.

### 2026-09-13 — #576 — Declined asked-for scope defers here, and the chain has a floor

The planning gate inverted its default, so a plain approval files the smallest usable version and leaves the rest offered. Asked-for scope the reviewer does not take is deferred rather than dropped, because dropping it would lose something the lead requested without telling anyone. The stub producer, its filer, its label resolution and its resumability already existed, and a stub planned later meets the same command and the same gate by construction, so the deferral reuses all of it rather than inventing a second carrier. The stub's number is recorded back onto the draft the way the epic's is, which is what stops a re-run of a partially completed filing from creating a second stub. It carries story titles only, because a deferred title is drafted again when it is planned, so criteria copied across would be criteria nobody approved for the epic that ships them. Deferral is recursive, so it needed a floor: a stub records how many stories it carries, and a run planning a one-story deferral files the remainder and defers nothing further. Requiring each deferral to be strictly smaller than the one before was considered and refused, because a deferred title is drafted again and the story count can legitimately grow, so the rule would either block a correct plan or be waived until it meant nothing.

### 2026-10-10 — #705 — A stub may be a sub-issue of an initiative, and promotion moves to its own page

The rule that a stub is never a sub-issue existed to prevent one deadlock. A stub inside an epic's own children blocks that epic's close. An initiative sits above the epic, and closing an epic never reads its parent, so a stub under an initiative cannot cause that deadlock. The rule therefore narrows to one exception, and every other parent is still refused by default: an epic, a story, a record, an unmarked issue, or a number that does not resolve. The filer checks the parent's declared kind itself instead of trusting each writer. The approved rewording pushed this page past the word cap, so the page was split. Promotion moved to stub-promotion: how planning fills in the same issue, the not-planned close of a stub too large for one epic, and the two invariants that state both. This page keeps what a stub is, who files it, and where it may sit. Refuted alternative: let the writing stage declare the parent's kind with a flag, and trust the flag. It needs no read from GitHub. It lost because the refusal exists so that writers are not trusted to get parentage right, and a flag brings that trust back.

### 2026-11-22 — #999 — Stubs name their feature issue

Every existing stub now names its feature issue in its Meta section, and close names the closed epic's feature issue on every stub it files and links the stub to it as related. Without the close change, stubs filed after the migration would not name their feature, and a query for a feature's open stubs would miss them. A failed link warns and never fails the close.

### 2026-12-14 — #1192 — Reciprocal link from intake-approval-gate

Mechanical reciprocity fan-out: intake follow-up filing moved to its own page. Each follow-up now names the feature settled at that gate. Nothing this page already asserted has changed.

### 2026-12-28 — #1309 — Reciprocal link from epic-draft-filing

Mechanical reciprocity fan-out. The epic-draft-filing page names this page because it files the approval gate's deferral stub by code, in this same shape and after every story exists. Nothing this page already states has changed.

### 2026-12-31 — #1285 — Reciprocal link from right-size-gate

Mechanical reciprocity fan-out. The split of oversized scope into stubs moved from the approval gate's page to its own. The approval gate keeps its edge for asked-for scope left unticked. Nothing about this page's own behaviour changed.

### 2026-12-31 — #1430 — A stub names its feature, and five stages write stubs

A stub with no feature is missing from its feature's list, and someone has to place it by hand. The filers now refuse one, so no writer needs a rule of its own. The page counted three writers; the intake gate already wrote stubs, and the decision review now files its own through the same batch path. Refuted alternative: let the filer add the missing feature line. It would change text the lead approved.
