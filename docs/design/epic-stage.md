# Why the `/nxs.epic` stage is worded the way it is

This document holds the reasons that were removed from the instructions of the `/nxs.epic` stage. The
stage keeps what a run acts on. It has one heading per phase or section of the stage, with the same name
and in the same order. Each reason stands in its original words.

A reason that the razor or the asset contract already gives is not repeated here.

## What this command does (read once)

- **The queue entry moved from planning to close.** "The queue entry is no longer created here. It is created at close (`/nxs.close`), so the queue holds only closed, drainable entries."
- **The feature folder has no backlog file.** "It holds no backlog file: deferred scope is an open issue carrying the unplanned label, so the feature tree carries no re-triage queue at all."
- **A foggy intent does not become stubs.** "Underspecified scope is referred to discovery, not answered with stubs."
- **Stubs did not replace the size gate.** "The right-sizing gate is kept."
- **A finished discovery goes through the ordinary filing path.** "That is what makes "a discovery-produced stub is accepted unchanged by promotion" true by construction rather than by a third copy of the stub contract."
- **Every query for planned epics must exclude the stubs.** "This is the accepted price of a stub keeping its issue number through promotion."

## Phase 0 — Resolve entry mode

- **A resumed run recovers its asset state.** "`ASSETS` lives in the context of the run that drafted; a resumed run has none of them. Phase 6 runs the rewrite and the `--asset-path` assertion only when `ASSETS` is set, so a resume that skipped this step would file the draft's local paths into the issues." The filing command now does the rewrite from `assets.json`, and the resumed digest still needs the store and its visibility.
- **The declared list never comes from the draft's prose.** "The intake file is the record of what the lead declared, and the rewrite in Phase 6 must match exactly those paths."
- **An abandoned draft needs no cleanup, and a resume looks only at run folders.** "There is no committed queue entry to resume, because nothing is committed at planning. A draft abandoned mid-run is simply never filed, and needs no cleanup: it is untracked".

## Resolve the feature

- **A resumed draft can already name its feature.** The stage now asks for the feature late, but "a draft written by an older version of this command may already carry `feature` and `feature_path` in its frontmatter."

## Phase 2 — Right-size gate (MANDATORY STOP)

- **Sizing comes before the draft.** It "catches obviously-oversized intent before any generation".

## Phase 2b — Emit decomposition stubs (oversized path)

- **A discovery's decisions are written twice (step 5).** "The gist is written twice because the two copies do different jobs. The **body** copy is the one promotion consumes, because promotion seeds its draft from the stub's body. The **comment** copy is the one that **survives**, because promotion rewrites that body wholesale; anything left only in the body is destroyed at exactly the moment the reasoning matters most. The duplication cannot drift, because **neither copy is ever edited again**. The hidden marker is what turns the surviving copy from an archive into an input: `/nxs.decision-record` finds it by that marker when it later designs the promoted epic."

## Phase 4 — Write the draft to the run folder (commit nothing)

- **An attached plan is part of the source text.** It is written "so an item drawn from the plan can be cited as asked".
- **The declared asset paths stay out of the draft's frontmatter.** "The frontmatter is embedded onto the epic issue as its meta block, and the Phase 6 assertion scans every line of the filing body, frontmatter included."
- **Nothing is published while drafting.** "The reviewer approves a draft that names files on the lead's machine, so a revise at the gate costs nothing and leaves the store unchanged."
- **The rule on the queue folder came from a success metric of an earlier epic.** "After this command completes, the working tree shows **zero** new files under `.nexus/queue/` (Success Metric 1)." The planning invariants block holds the rule now.

## Phase 4b — Epic gate (nxs-epic-gate)

- **The lead decides what happens to an open question, not the epic gate.** "Their disposition belongs to the user at the **Phase 5 open-questions gate** (`answer` vs. `proceed` with them embedded), not to this gate."

## Phase 5 — Approval digest (MANDATORY STOP)

- **`revise` leaves the stored check result beside the draft.** It is left there "so the attach step runs on the resumed filing too".
- **`revise` leaves the run folder as it is.** "Nothing is committed, so there is nothing to clean up".

Applying the approved set:

The stage applied a selection by hand until `nexus epic-file` took it over. The step numbers below are those of the stage before that change.

- **The reading list is written before the filing body is derived (step 0).** "The list is written into the draft's frontmatter before the filing body is derived, and the existing metadata block carries it onto the issue unchanged."
- **Closure is re-checked before any edit (step 3).** "Nothing has been edited at this point, so there is nothing to undo."
- **The necessity line is re-derived from the filed story set (step 4).** "It reaches the filed issue, so a line still naming a story nobody filed asserts a necessity the epic does not have."
- **The re-derivation runs on a difference in either direction (step 5).** "An addition and a removal both change the set, and all three of these are properties of the set rather than of one direction of travel."
- **The complexity rollup is checked mechanically, but not the judgment in it (step 5).** "The check is that the judgment was made over the stories actually filed, and is stated."
- **The needs-design label follows the new rollup (step 5).** "Otherwise the epic filed demands a record it does not warrant, or omits one it does."
- **A risk or scope banner is re-derived or removed (step 5).** "A stale banner asserts a sizing the epic no longer has, to every future reader of the issue."
- **The checker and the gate run again on the edited draft (step 6).** Checking closure again "is cheap and catches an edit that went wrong". "A set the reviewer assembled at the gate has been checked by nothing until both have run."

## Phase 6 — File the epic and story issues (on approve)

- **Criterion IDs are written when the filing body is derived.** "The numbering happens here, after the lead's cuts, so the digest and the labelled draft `epic.md` carry no criterion ID and a cut leaves no gap; deriving again from the same approved draft gives the same IDs."
- **The derive step asserts its own output.** "`--assert-clean` runs the same assertion over a body derived some other way, and every other stage's filing body still goes through it."
- **Every command names `epic.filing.md`.** "The two files have different jobs, and a blanket sentence cannot carry the distinction through a dozen concrete commands."
- **A repeated run files no second epic issue (former step 1).** The rule came from a success metric of an earlier epic: "Success Metric / AC: a re-run reuses the recorded number".
- **The implementation sequence has no file of its own (former step 5).** The resolver rebuilds the table on demand, "so there is **no** queue `epic.md` to append it to".

The filing steps below left the stage when `nexus epic-file` took them over. Their step numbers are those of the stage before that change.

- **Filing is one step for the epic and its stories.** "There is no separate task command. The story is the implementation unit, so each story becomes one GitHub issue, child of the epic issue."
- **A promotion keeps the stub's number.** "So the number the scope was deferred under is the number it ships and closes under, and every dependency edge and body mention written back then stays valid."
- **The epic number is recorded on the labelled draft.** "The derived file is rebuilt from `epic.md` on every run, so a number recorded only on it is lost the moment the run is repeated, and the next run files a second epic issue."
- **The needs-design label is a declarative gate.** "The downstream gates decide "should this epic have a record?" from the issue graph alone, so an epic filed by hand outside Nexus (no label, no record) is treated as an epic without a record rather than an error."
- **The sequence follows the approved ordering block.** "The ordering was settled in Phase 3 and shown to the reviewer at the digest; deriving it again here from scratch would file an ordering nobody approved."
- **A story has a temporary ref while the batch is filed.** "It exists only so a story can name a sibling before `gh issue create` has created any issue numbers."
- **Story bodies are copied from the derived body.** "Transcribing from the labelled `epic.md` would carry a provenance label onto a story issue, which is the one leak the derived body exists to prevent." "The epic was approved at the Phase 5 digest on that wording, so a sentence rewritten here would reach the issue unapproved."
- **Criterion IDs are checked before any issue exists.** "The story issues are filed with their IDs already in place, and no stage changes a filed story's text afterwards to add one."
- **Each copy is checked like the original.** "A transcription is a copy made by hand, and for a six-story epic six of the seven bodies that reach GitHub are copies. Clean-by-copying is the remembered-not-checked mode the derived body exists to end."
- **The sequence has no committed file.** "The authoritative dependency graph lives on the GitHub issues themselves."
- **The sequence is reported by issue number.** "The ref is positional, so keeping it would hand every story a second name that silently shifts whenever the epic is re-scoped."
- **The feature index links the issue.** "The entry must be a clickable **markdown link** to the issue, not a bare `#<EPIC>` ref (a bare ref does not resolve in a repo `.md` file)." A bare `gh repo view` "answers for the current repo and builds a URL into the wrong repository whenever the epic was filed elsewhere."
- **The feature index has no backlog section.** "A per-feature backlog view would be a text search over issue bodies: brittle, and several links all meaning the same thing."
- **A discovery planned as one epic keeps its reasoning on the epic.** "It files **no stub**, so there is no stub body to carry its reasoning." "A reference is never sufficient, because the folder is removed once the discovery ends."
- **The deferral stub is an ordinary stub.** "The thing deferred is an epic nobody has planned yet and meets this same command and this same gate when it is planned."
- **Declined model-added scope leaves no trace.** It is discarded "because regenerating it later is cheaper than carrying it as an open item somebody has to triage." "An empty deferral is not an artifact."
- **The deferral stub carries titles only.** "A deferred title is drafted again when it is planned, so criteria copied across would be criteria nobody approved for the epic that ships them." It takes no part of `source.md`, "which may hold anything the lead pasted."
- **The count of deferred stories is exact.** "A stub that says `1 stories` is a floor the next run does not recognise."
- **A one-story deferral defers nothing further.** "The request makes deferral recursive, and without a floor the tail of an initiative recedes indefinitely, each round deferring a remainder that is never built. The floor is checkable at the moment it matters and needs no history."
- **A complete run deletes its folder.** "Everything `${DRAFT_DIR}/epic.md` and `${DRAFT_DIR}/epic.filing.md` held now exists on GitHub instead".
- **An incomplete run keeps its folder.** A re-run "finishes the filing instead of starting over", and its checks "depend on the files a re-run needs still being there".

## Epic document structure

These were the "Notes on the shape (vs. the pre-refactor epic)".

- "**No three-scenario timeline table and no complexity appendix**: the rating and its drivers live in frontmatter (`complexity`, `complexity_drivers`)."
- "**No glossary.** Terms that name durable concepts are routed to a concept page's `aliases:` at close time (System B), not stored in the epic."
- "**No Business Value section**: it is speculative generation (nobody specifies it upfront). The WHY lives in `## Description`; the measurable outcomes live in `## Success Metrics`."
- "**Personas are deviations-only**: the canonical set is `<docs-root>/product/context.md`."
- "**`### Story 1:` numbering is a pre-filing artifact of this draft**, which exists before any issue is created and so has no issue numbers to use. It is not the shape of a materialized epic: once the issues exist, the resolver identifies each story as `### Story #<issue>:` and the sequence table keys on `#<issue>`. Nothing downstream ever refers to a filed story by position."
- **References inside a materialized epic stay bare.** "The epic's own `issues_repo:` frontmatter (present whenever the epic was filed into a repository other than the resolving checkout) is what gives them a declared home. Qualifying them here as well would break the parse contract the line above states and every downstream reader (`/nxs.close` §1.1, the epic-verdicts reader) holds on those exact bare forms."
