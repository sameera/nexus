---
name: nxs.decision-record
description: Add the architectural decision record to a planned epic, approval contract first: how the design works in the epic's own words, an approval brief of what needs a decision and what each choice costs, the guarantees the build must keep, and the risks, with each decision's reason and refuted alternative in an appendix. Tiered by complexity. Reads the epic and its stories; files the record as a sub-issue of the epic issue (its durable home) and moves the epic from needs-design to in-progress, with approval being the close of that sub-issue. An old-contract committed queue entry still gets decision-record.md beside epic.md. With `--from <path>` it imports an existing design doc (a developer HLD or plan) as the authoritative basis for the record instead of analyzing from scratch; with `--revise` it reopens an approved record, records what it supersedes, updates it, and re-closes it. Next stage is implementation, then /nxs.analyze validates conformance.
category: engineering
tools: Read, Grep, Glob, Write, Bash, Task, Skill, AskUserQuestion
model: inherit
---

# Role

Produce the **decision record** for one planned epic. The record is the focused architectural "why"
that the distiller later mines. It must give design coverage for every story in the epic. Coverage
is verified here (Phase 3), not by a downstream gate. The record is human prose, tiered by
complexity. Its home is a **sub-issue of the epic issue**: one copy, durable from the start,
addressable by the issue-reference form the knowledge store already uses for provenance.

**Approval is a native act:** closing that sub-issue. Nexus writes no approval field. The approving
account and the approval time come from the issue timeline, and an unapproved record visibly blocks
every stage downstream of it.

**The design spans the whole epic, not a single story.** One record covers the epic. Its decisions
and guarantees must hold across every story; that is what coverage means. The **story** is the unit
of *implementation* and of the GitHub issue, and there is no task layer below it. The story is
not the unit of design. Read all stories together and design for the epic.

You delegate the analysis to the `nxs-architect` agent, then format its output into the
decision-record template the installed release ships, and file it as the record sub-issue. For an old-contract epic that has a
committed queue entry, write the record into that entry.

**Finish line:** the record is filed as a sub-issue of the epic, closed as approved or left open
for review, and the Phase 5 report is printed. **Gates:** the no-record confirmation when the epic
claims no design (Phase 0.2), the clarification gate (Phase 2), the pre-filing checkpoint (Phase
3.5), and the approval gate after filing (Phase 4).

Load the **`nxs-run-discipline`** skill before anything else. It governs how this stage runs
between the gates named here.

# User Input

```text
$ARGUMENTS
```

`$ARGUMENTS` may name a queue entry, an `epic.md`, or its directory. Empty is the normal case:
resolve the entry from the current branch in Phase 0.

**Import mode (`--from <path>`).** If `$ARGUMENTS` contains `--from <path>` (string-matched, like
`/nxs.epic --resume`), the decision record is derived from the **existing design doc** at `<path>`
instead of a fresh from-scratch analysis. That doc may be a developer HLD, a plan, or any
out-of-band design write. This is the supported bridge for work designed outside the pipeline
(CLAUDE.md: "a developer HLD … enters Nexus only via the lead's `/nxs.decision-record --from` at
approval"). The doc supplies the *why*; the queued `epic.md` still supplies the scope the record must
cover. Strip the `--from <path>` token before resolving the entry path from the rest of `$ARGUMENTS`.

**As-built mode (`--as-built <pr>`).** Only the retroactive `nexus implement` run selects this
mode, always together with `--from <path>` naming the
as-built design document it wrote. `<pr>` is the run's pull request. Refuse, filing nothing, unless
the epic has no decision record sub-issue and the named pull request is open, its head branch is
`nxs/epic-<epic>`, and its body states that the epic was built without a decision record. In this
mode every interactive stop is replaced by a defined run decision:

- Skip the no-record confirmation of Phase 0.2: the run already chose to build without a record.
- Answer each Phase 2 clarification from what was built, and state each answer as the run's choice.
  Where the as-built document gives no reason for a choice, write that the reason was not recorded;
  never supply one.
- Run the shared draft checker as in every run; its blocking findings still block filing.
- If anything would be placed under "Resolve before approval" — a BLOCKER risk, or an ADDRESS risk
  another epic delivers that nobody has accepted — file nothing and stop, naming those items.
  "Before implementation" is empty by construction, because the build is done.
- Skip the Phase 3.5 checkpoint. File the record as drafted: the body opens, after its title, with
  this paragraph, with `<pr>` as the pull request reference:
  "This decision record was written after the build by the retroactive `nexus implement` run of pull request <pr>. That run made the decisions below and approved this record; the
  lead neither decided them nor reviewed this record before approval." It stays plain prose with no
  machine block.
- Swap needs-design for in-progress as in every filing, then close the record as completed. The
  close is recorded under the lead's account; the opening paragraph names the run as the approver.
- Never revise an existing record and never file a second one.
- End by listing the checkpoint's "what the model added" lines and the checker's observations, so
  the run can quote them onto its pull request.

Run by hand without `--as-built`, the stage stops at every gate: the no-record
confirmation, the clarification gate, the pre-filing checkpoint and the approval gate.

**Revision mode (`--revise`).** If `$ARGUMENTS` contains `--revise` (string-matched), the epic's
**approved** record is being changed rather than written for the first time. The token selects
**which filing path Phase 4 takes**. It does not select where the run starts. Run Phase 0.2's
**resolution** steps 1–2 as usual, because they establish `$REPO_ARG` and the label names every
later `gh` call needs. Skip its step-3 **gate**: that gate answers "does this epic warrant a
record", and a revision already presupposes the answer. Then run **Phase 0.4** and **Phase 0.45**
(both run on every path, revision included) and **Phases 1–3** to produce the new body. File the body through
**Phase 4.5**, which reopens the record, records what is being superseded, updates the body, and
re-closes it. Strip the token before resolving the entry path. Without an existing closed record
there is nothing to revise: say so and run the normal path instead.

**A revision that only re-groups risks** corrects where the approved Approval brief lists them, for
example an accepted outside-epic dependency still under "Before implementation". Tell the architect
in Phase 1 that the design is unchanged. Phase 1 then carries every decision, guarantee and risk
forward unchanged, with its ID and its text, and Phase 3 rebuilds only the brief. The Phase 4.5
comment's *what changed* names each moved risk and the group it left.

**Assets (`--assets <path>[,<path>…]`).** Any filing path, `--revise` included, may carry local
files that the record sub-issue should show, such as the diagram a decision was made against or a
sketch of the chosen shape. The flag is repeatable and its value comma-separated. Strip every
`--assets` token and its value before resolving the rest of `$ARGUMENTS`, and keep the paths
**exactly as written**. Load the **`nxs-assets`** skill before handling it. Run the intake step as
soon as Phase 0 has resolved the epic and **before Phase 1's analysis**, naming every declared path:

```bash
nexus assets check --asset <path> [--asset <path> ...]
```

- **Non-zero exit → stop and report the diagnostic verbatim**: a missing path, two assets sharing
  a file name, a malformed `asset-store` value, or a store GitHub cannot read. Nothing has been
  drafted and nothing has been published.
- **`{ "state": "unsupported", … }`** → the repository declares no asset store. Say so once on the
  console (*assets are unsupported for this repository: no asset-store is declared*), set
  `ASSETS = none`, and continue **exactly as without the flag**: the record is drafted and filed
  with no asset references, and the files are written nowhere else instead.
- **`{ "state": "declared", repo, branch, visibility, assets }`** → record `ASSETS` (the paths, in
  the order given), `ASSET_STORE` and `ASSET_VISIBILITY`. The visibility is read here once, for the
  Phase 3.5 checkpoint's store line only. It never selects how an asset is referenced.

An asset is a **picture of a decision, never a substitute for its why**. The body stays
decisions-and-rationale prose, and every decision still carries its rationale in words.

## Interaction convention — actionable choice gates

Every point where this command asks the user to choose (the multi-entry epic selection in Phase 0
and the open-clarification gate in Phase 2) is presented through the **`AskUserQuestion`** tool,
not a free-text prompt. Render any context first as ordinary markdown, then call `AskUserQuestion`
with one option per choice (a short label plus a one-line description of its effect). One option
renders per line in both the VS Code extension and the terminal. The user can always pick "Other"
for a custom answer.

## Prose convention — human-facing artifacts

Two content rules apply to every human-facing artifact this command drafts. Write concrete, not
abstract: "there are two copies of the record; one can go stale", never "state duplication risks
divergence". Add nothing: every sentence carries a fact, a decision or a consequence. The six form
rules sit in a rule block directly above the step that writes the draft. Draft plainly the first
time. There is no translation pass, no pre-translation copy and no verify step on an artifact this
command authored. File the drafted file verbatim.

Run the phases in order.

## Phase 0 — Resolve the epic (dual-read: committed entry, else resolve from the issue)

The epic and its story issues already exist (filed by `/nxs.epic`). Obtain the epic from a committed
queue entry (an old-contract epic). When nothing was committed at planning,
resolve its issue number through the resolver instead. `/nxs.decision-record` **reads** the
epic; it never hard-fails with "queue entry not found" just because planning committed nothing.

1. **Explicit path**: if `$ARGUMENTS` points at a queue entry / `epic.md` / its directory, use that.
   Record `QDIR` = that directory and skip to step 4.
2. **Committed entry (transitional)**: otherwise glob:

    ```bash
    ls -d .nexus/queue/*/epic.md 2>/dev/null   # an entry is a dir carrying epic.md
    ```

    A `.nexus/queue/epic-<n>/` holding only per-user decision scratch (`--revise` on an epic already
    in implementation) is **not** a committed entry, which is why `epic.md` is required.

    - **≥1 entry** → **1** → use it; **>1** → read each `epic.md` title and ask
      which via `AskUserQuestion` (label = epic title, description = queue path + complexity). Record
      `QDIR`. Old-contract epics take this path; every other epic takes the resolver path.
    - **0 entries** → go to step 3.
3. **Resolve from the issue number**: no committed entry exists, so reconstruct the epic (invariant
   11: zero reads of a committed planning file; the story set + success metrics come from the live
   GitHub issue state at resolve time):
    - **Epic issue number:** the explicit `#<n>` / `<n>` in `$ARGUMENTS` if given.
      Otherwise derive it from the current branch's linked issue: the issue its open PR closes, then
      that issue's **parent epic** (`gh pr view --json ...` for the branch's PR and its closing issue;
      or the `#<n>` in the branch name). If you cannot determine it unambiguously, ask the user for
      the epic issue number and stop until answered.
    - **Materialize:**

        ```bash
        nexus epic-resolve --epic <n>
        ```

      On a non-zero exit, report the diagnostic (`epic-resolve <problem>: <message>`) and stop. On
      success it prints `{ epic, targetRoot, outPath, record }`. Record `QDIR` = the directory of
      `outPath` (a materialized `epic.md` under the gitignored `.nexus/tmp/`) and keep `record`,
      which is the epic's decision-record sub-issue (`{ number, state }`), or `null` when it has none.
4. `QDIR` **must** contain `epic.md`. If it does not, ERROR. Stop.

**Decision-record home.** On the **committed-entry** path (an old-contract epic), `QDIR` is the
committed queue entry and the record is committed there. On the **resolver** path the
record's home is a **sub-issue of the epic issue**; see Phase 4. On that path
**no `decision-record.md` is written anywhere**.

## Phase 0.2 — Does this epic warrant a decision record?

Not every epic needs one. The answer is read from the **issue graph**, never remembered: the
**needs-design** label on the epic issue is the claim, and the record sub-issue is the artifact.
That is what makes an epic filed by hand outside Nexus, with no label and no record, work for free.

1. Resolve the target repo and the label names **through the shared publishing resolver**, never by
   parsing `settings.yml` yourself. The epic issue may live in a repo other than the one this
   command runs in:

    ```bash
    ISSUES_REPO="$(nexus config resolve epic-repo --root "<root>")"
    REPO_ARG=""; [ -n "$ISSUES_REPO" ] && REPO_ARG="-R $ISSUES_REPO"
    NEEDS_DESIGN="$(nexus config resolve needs-design-label --root "<root>")"
    IN_PROGRESS="$(nexus config resolve in-progress-label --root "<root>")"
    RECORD_LABEL="$(nexus config resolve record-label --root "<root>")"
    ```

    `<root>` is the repo root. An empty `ISSUES_REPO` means the epic lives in the current repo and
    `REPO_ARG` stays empty. **Every `gh` call below (`issue`, `label`, `api`) carries
    `$REPO_ARG`**, and it is the only form used.

    Load the **`nxs-issue-reference`** skill before writing any epic, record or story issue number
    into the record body or a terminal report. The record is filed as a sub-issue of the epic, in
    `$ISSUES_REPO`, so most such numbers stay bare there. A story citation qualifies only when
    `$STORY_REPO` (`nexus config resolve story-repo`) names a different repository.

2. Read the epic issue's labels and its record sub-issue. The resolver already reported the sub-issue
   as `record` in its JSON output / the materialized frontmatter's `record` + `record_state`:

    ```bash
    gh issue view <epic-issue> $REPO_ARG --json labels --jq '[.labels[].name]'
    ```

3. **Decide the run's shape:**

    - **Record sub-issue already exists** → this is a re-run or a revision. **Continue to Phase 1**
      as normal; the body a re-run files still comes from Phases 1–3. Phase 4 step 2 then targets
      the existing sub-issue, and a second record is never filed. A record that is already
      **closed** is approved and frozen. Changing it is **Phase 4.5**, whose first act is the reopen.
    - **`needs-design` present, no record sub-issue** → the normal path. Continue to Phase 1.
    - **Neither present** (an S epic, or a hand-filed epic) → the epic claims no design is needed.
      Confirm with the lead via `AskUserQuestion`: **"Proceed without a record (Recommended)"** vs
      **"Design it anyway"**. On the first, stop and report that the epic proceeds without a decision
      record (file nothing, change no label), in step 4's layout with Changed reading "nothing". On
      the second, continue to Phase 1 and let Phase 4 apply the labels as usual.

4. **The no-design-needed outcome is available at every checkpoint below.** Whenever the analysis
   (or the lead's judgement at the Phase 2 / Phase 3.5 gates) concludes that no record is warranted:

    - file **no** sub-issue and write **no** record file;
    - remove the needs-design label from the epic issue:

        ```bash
        gh issue edit <epic-issue> $REPO_ARG --remove-label "$NEEDS_DESIGN"
        ```

    - report in the run-discipline skill's layout, and stop:
        - **Blocked on me:** nothing. Next: implement the stories, then `/nxs.analyze`, which runs
          in its degraded no-invariant mode.
        - **Changed:** the needs-design label removed from the epic issue; no record filed.
        - **Found:** plainly, that **the epic proceeds without a decision record**.

    This is the only deliberate way to reach "this epic legitimately has no record". That is also
    the only state in which `/nxs.analyze` may run in its degraded no-invariant mode.

## Phase 0.4 — Read the discovery gists off the epic issue

An epic that came from a `/nxs.discover` discovery carries the decisions that discovery resolved, as
comments on the epic issue written when the discovery was promoted. Read them **before** analysing,
so the record is designed on top of what was already settled instead of re-deriving it.

This is the **only** change discovery makes to this command. It runs on every path (normal, import,
and revision) and needs no flag: the epic issue either carries marked comments or it does not.

1. Fetch the epic issue's comments and keep **only** the ones whose body contains the marker
   `<!-- nexus:discovery-gists -->`:

    ```bash
    gh issue view <epic-issue> $REPO_ARG --json comments \
        --jq '[.comments[] | select(.body | contains("<!-- nexus:discovery-gists -->")) | .body]'
    ```

    `$REPO_ARG` is the resolved issues-repo from Phase 0.2.

2. **No marked comment** → this epic did not come from a discovery. Continue with no
   new prompt, no new question, and **no empty section** anywhere in the record. Skip the rest of
   this phase.

3. Otherwise keep the collected gists as **`DISCOVERY_GISTS`** for Phase 1.

**Only marked comments are read.** Feeding an epic issue's ordinary discussion to the architect
degrades the input. Capturing an out-of-band decision comment in general is not solved here.

**This command never edits or removes those comments.** They are the only durable carrier of the
discovery's reasoning once the discovery folder is gone.

## Phase 0.45 — Read the initiative's kept context

An epic planned from a stub under an initiative sits under that initiative, and the initiative may
keep the planning context of the session that produced it, on its own issue: a summary in its body,
and the full context collapsed in the body or in numbered comments. Read it **before** analysing, so a design decision the session already made
is carried into the record instead of being decided again.

This runs on every path (normal, import and revision) and needs no flag. Look the context up through
the same lookup stub planning uses:

```bash
nexus initiative-context lookup --issue <epic-issue> --out "${QDIR}/initiative-context.md"
```

- **`context-changed` → ask the lead to accept or restore.** The diagnostic names the initiative. Preview the edit:

  ```bash
  nexus initiative-context restamp --issue <initiative>
  ```

  Show the lead every change it prints: the part (or the body), the editors, and the diff. When `baseline` is `not-found`, say that the filed version is no longer in the edit history, so the diff shows the whole context as new. Ask once: accept the edited context, or stop and restore it. On accept, run `nexus initiative-context restamp --issue <initiative> --accept <token>` with the preview's token, run the lookup again, and continue from its result. On stop, or when no lead can be asked, stop before drafting and report the diagnostic verbatim. A non-zero restamp exit (an editor without write access, a missing part, an unreadable history, or a context that changed after the preview) stops the run the same way; report it verbatim.
- **Any other non-zero exit → stop before drafting and report the diagnostic verbatim.** The lookup
  reads the initiative issue only, never the checkout. `context-missing` names the initiative and the
  part that is missing; `comments-unreadable` means its comments could not be read; `legacy-folder`
  means its body still names a context folder, which must be moved onto the issue.
- **`no-initiative`**: the epic has no initiative above it. Continue with no new prompt,
  no new question, and **no empty section** anywhere in the record. Skip the rest of this phase.
- **`body-only`**: say that no additional context was found. Keep the initiative's body, which the
  lookup wrote to `${QDIR}/initiative-context.md`, as **`INITIATIVE_CONTEXT`** for Phase 1.
- **`context`**: say whether the context was read from the initiative body or its numbered comments,
  and name each comment the lookup ignored on stderr with its author. Keep
  `${QDIR}/initiative-context.md`, the initiative's body and its context, as **`INITIATIVE_CONTEXT`** for Phase 1.

**This command never edits the initiative or its context,** except the restamp the lead accepts
above, which rewrites only the context's record. It copies no part of the context
into the record or a comment. A decision the context settled is restated in the record's own words,
with its reasoning.

## Phase 0.5 — Load the design doc (import mode only)

**Skip without `--from`.** With `--from <path>`, read the design doc at `<path>`. It lives outside
the queue, as a docs-space HLD or a machine-local plan. If it does not exist or is empty, ERROR and
stop, because import mode has nothing to import. Keep its content as **`IMPORT_DOC`** for Phase 1.
The doc is the authoritative *why* source; the from-scratch architect analysis is replaced by a
**doc-derivation** pass (Phase 1). The doc may contain code, file paths, and type names. Those are
**stripped** when deriving the record, because the record is decisions-and-rationale prose only
(§template rule: no file paths / type names / API specs).

## Phase 0.6 — Read the epic's reading list

Run `nexus reading-list --check "${QDIR}/epic.md"`. It reads the `concepts:` list from the resolved epic and checks each name against the concept store. Pass the full text of every page it reports under `read` to the architect as `READING_LIST_PAGES`, whole: do not summarise, extract or truncate, because the refuted alternatives live in decision-log prose that no extraction finds reliably.

- A page under `missing` (no such page, or not active) is **named to the lead in the run's output and in the record**, and the run continues without it. It is never an error.
- An epic with no `concepts:` field, a hand-filed epic or one filed before the reading list existed, reads as an empty list.
- Keep the command's `sentence` as `PAGES_READ`. Phase 3 writes it as the first line of Concept-store changes, so the record always says which pages it read, or that it read none.

## Phase 1 — Architectural analysis (delegate to nxs-architect)

**Resolve the docs root first**. The architect reads context under it and never resolves it for
itself. Run the docs-root read-out:

```bash
nexus workspace docs-root
```

Capture the printed line as **`<docs-root>`** (`docs` for single-repo/member, `.` for a repo-root hub,
or the override). **On a non-zero exit, stop and report the diagnostic**. Never pass a fake `docs`
value, and never treat failure as "context absent".

Invoke `nxs-architect` in **decision-record mode**. The architect produces the decision *content*:
the "why", not a 16-section document.

**Choose the record's template before the call** (Phase 3 step 1). The choice tells the architect
which format to return, and a failed template lookup stops the run there, before any analysis is
spent.

**Import mode (`--from`):** pass `IMPORT_DOC` (Phase 0.5) as the FIRST, authoritative input and tell
the architect to **derive** the record from it: extract the decisions, the refuted viable
alternatives, the trade-offs, the guarantees, and the BLOCKER/ADDRESS risks the doc already states, rather than
re-designing from scratch. Fresh reasoning is used only to (a) abstract any code / file paths / type
names in the doc into domain prose and (b) verify story coverage. Any decision the doc states without
a *why*, any choice made without recording the viable alternative it beat, or any doc claim that
needs human ratification becomes an **Open Clarification** (the Phase 2 gate). Import never silently
invents a rationale the doc did not contain.

**Discovery gists (`DISCOVERY_GISTS` from Phase 0.4, when present):** pass them as an
**authoritative input** alongside the epic and its stories, and tell the architect that these
decisions are **already settled**. Its job is to design on top of them, not to re-decide them.

They **do not replace the analysis**. The architect still designs the epic from scratch and the
coverage requirement below still applies to every story. The gists do **not** go through `--from`.
Import mode treats its document as *the* design, but a gist decides *what* to build and at what
scope. A gist carries no guarantees and settles almost nothing about how the epic is built, and that
is the part of a record the conformance gate later checks against.

A gist that **states a decision without its reasoning** becomes an **Open Clarification** for the
human, exactly as an unexplained decision in an imported design doc does. Never invent the missing
*why*.

**Initiative context (`INITIATIVE_CONTEXT` from Phase 0.45, when present):** pass it the same way,
as decisions **already settled**, read the way the discovery gists are read. The architect states
each design decision the context settled in the record as decided, with the context's reasoning,
and does not present it as an open choice or reopen it. Three rules bound it:

- A settled decision **with no reasoning** in the context becomes an **Open Clarification**. Never
  invent the missing *why*.
- **The epic wins.** The approved epic was decided after the context was written. Where the epic and
  the context disagree, the record follows the epic and names the departure from the context.
- The context is an input, not a substitute: the architect still designs the epic and still covers
  every story. A decision the context makes about a sibling epic under the same initiative is not
  this record's to state.

```
Invoke: nxs-architect
Topic: Decision record for epic "<epic title>"
Resolved docs root: <docs-root>   # every doc path below is under this; on a repo-root hub it is `.`
Inputs to read:
- <IMPORT_DOC path>          # import mode ONLY (--from): the authoritative design doc — primary why source
- DISCOVERY_GISTS            # when present (Phase 0.4): decisions the discovery already settled —
                             #   authoritative, already decided, NOT a substitute for this analysis
- INITIATIVE_CONTEXT         # when present (Phase 0.45): the initiative's body and kept context —
                             #   decisions already settled; state each as decided, with its reasoning;
                             #   no reasoning → Open Clarification; the epic wins a disagreement
- ${QDIR}/epic.md            # the epic and ALL its user stories — authoritative scope
- <docs-root>/product/context.md    # personas, strategy (reference, don't re-tabulate)
- <docs-root>/system/stack.md       # technology stack
- <docs-root>/system/standards/*    # standards-conformance pass (flag deviations + justify)
- READING_LIST_PAGES         # the full text of every active page named in epic.md `concepts:`
                             #   (Phase 0.6): summary, behaviour, invariants and decision log, whole.
                             #   Treat their recorded invariants as binding and their refuted
                             #   alternatives as already decided. Do not search the docs for pages.

Record format: approval-first   # or: old format, for a --revise of a record approved in
                                #   the old format (chosen by Phase 3 step 1, before this call)
                                #   — then ask for the old sections instead of the list below

Produce, as human prose (no machine block, no file paths / type names / API or schema specs).
Number decisions D1…, guarantees G1…, risks R1… so each can cite the others by ID:
- MECHANISM: a Terms list defining once every internal name the decisions use, then the steps
  and data the decisions rely on (diagram only if load-bearing). Enough for the stage to write
  How it works from it in the epic's vocabulary.
- DECISIONS (core): one entry per real decision, every field given, `none` where it is empty:
  Decision; Why; Refuted viable alternative (only if a competent engineer might genuinely have
  chosen it and it lost on a real trade-off — never a strawman; otherwise `none`); Trade-off
  (what the choice gives up); Epic commitment affected (the issue, the exact current wording
  quoted from the epic or story, the exact new wording, status pending); Delivered by (the story
  that delivers it; a decision no story delivers is new scope and must be said so); Guarantees
  (the IDs it supports).
- CONCEPT CHANGES: for each place the design contradicts or replaces a statement on a listed page,
  the page, the statement quoted exactly as the page words it, the replacing statement, and the
  decision that causes it. The decision's trade-off names the recorded reasoning it reverses. If the
  design contradicts no listed page, say so.
- GUARANTEES the build must preserve, including security boundaries: one checkable sentence each,
  grouped under headings naming what a reviewer checks, each ending with its supporting decision
  IDs. Behaviour already true that must not break goes under "Existing behaviour to preserve".
  Per-subsystem only — route any cross-cutting NFR budget to <docs-root>/system/standards/ instead.
- RISKS limited to BLOCKER / ADDRESS (those that force a human decision), each ADDRESS risk with
  who delivers its mitigation (a story of this epic, another epic named by its issue, or existing
  behaviour) and whether that plan is already made. When another epic delivers it, say in the
  risk's own text whether the owner accepts the gap until that epic ships; say it only where the
  epic or the lead says so. No likelihood×severity matrix, no speculative risks.
- CONCEPT-STORE CHANGES: only a concept-page statement the design changes, quoted, with its new
  wording.
- OPEN CLARIFICATIONS: ⚠️ NEEDS CLARIFICATION items only the human can resolve.

Do not write a summary or an approval brief: the stage writes How it works and the brief from
the fields above.

Coverage requirement: the decisions + guarantees must give design coverage for EVERY user
story in epic.md. An uncovered story fails this record's coverage requirement (verified in Phase 3).
Where a story needs a design split, describe it as a change to that story's scope — NOT a new task —
and give it as that decision's Epic commitment affected. The lead applies it; nobody edits the story.
```

**MANDATORY STOP:** do not format the record until the architect analysis returns.

## Phase 2 — Resolve open clarifications (MANDATORY STOP)

The architect may return `⚠️ NEEDS CLARIFICATION` items: design questions only the human can
answer. **Every one must be answered before the record is written.** They are a hard gate, not a
section to ship unresolved (mirrors the open-question block in `/nxs.epic`).

1. Collect every open clarification from the architect's output.
2. **None** → continue to Phase 3.
3. Otherwise present them **one at a time** through `AskUserQuestion`: render the question and its
   context as markdown, then call the tool with one option per plausible answer (the architect's
   proposed default first, labelled "(Recommended)"). The user can always pick "Other" for a custom
   reply.
4. Fold each answer into the decision-record content: into the affected decision, guarantee or
   mechanism. An answer that changes a story's scope is recorded as that decision's **Epic
   commitment affected** (the design-split rule), with the story's exact old and new wording. It is
   not a new open question, and this stage never edits the story issue itself.
5. **Write gate:** no open clarification reaches the written record. The approval-first template
   has no section for one, and the old-format template's `## Open Clarifications` section stays
   **empty**. If the `AskUserQuestion` UI is dismissed or skipped without answers, **stop and
   report that the gate is still open**. Do not fall back to writing the unresolved markers into the file, and do not
   proceed to Phase 4.

## Phase 3 — Format into the decision-record template

Write one idea per sentence. Put an aside in its own sentence, never between em-dashes. Use no
idiom or coined shorthand. Prefer the common word when it means the same thing. Name the noun when
"it" could point at two things. Say the exact strength you mean: "may", "should" and "must" differ.
Not "closure instantiates the entry, whose subsequent ingestion populates the store" but "close
creates the entry, and distill moves the entry into the concept store". Frontmatter, fenced code,
machine blocks, hashes, label names, shell commands and Given / When / Then lines stay as written.

1. **Choose the template, ask the installed release where it is, then read it.** Templates come
   from the installed release, through the template lookup, and never from a copy in this
   repository. Read the template only at the path the lookup prints, never at a path you build
   yourself, such as one under `common/templates/`.

    - **Every record, by default:** the approval-first format.

        ```bash
        TEMPLATE="$(nexus template-path decision-record-template.md)"
        ```

    - **A `--revise` of a record approved in the old format:** its approved body
      (`gh issue view <record> $REPO_ARG --json body --jq .body`, or the committed
      `decision-record.md` on the old-contract path) has a `## Constraints & Invariants` section and
      no `## Guarantees` section. Draft the revision from the old-format template, and tell the
      architect in Phase 1 that the record is in the old format. A revision keeps the format its
      record was approved in. The checkpoint marks the approved lines as frozen by matching their
      text, and a record converted to the new format would match none of them.

        ```bash
        TEMPLATE="$(nexus template-path decision-record-template-v1.md)"
        ```

    If the lookup exits non-zero or prints nothing, stop and report the lookup's message, and draft
    nothing. Printing nothing means the `nexus` on the path predates the template lookup; the remedy
    is to upgrade the release, or for a maintainer to rebuild it. Do not look for the template
    anywhere else.
2. Read the epic's `complexity` frontmatter from `${QDIR}/epic.md`. It is the story-size rollup
   and selects the **required-section tier**. Apply the tier explicitly, not as a heuristic. If
   `complexity` is absent (a hand-filed epic resolved from an issue with no `nexus:epic-meta`
   block), default to **L**: require all sections rather than risk under-documenting.

    | `complexity` | Required sections |
    | --- | --- |
    | **S** or **M** | **How it works**, **Guarantees** and the appendix's **Decisions and reasons**. All other sections optional: omit if empty; do not force-fill. |
    | **L** or **XL** | **Every** template section. A required section left empty states why. |

    The **Approval brief appears at every size whenever any of its groups has an entry**, because it
    is a list fixed by rule and a tier cannot make it optional. At L or XL an empty brief states
    why, like any other empty section. Concept-store changes is present in every new-format record at every size: it opens with the pages-read sentence, then lists the changes the design makes to concept-store statements. The rule lives here, not in the template.

    An old-format revision keeps the old tiers: **Key Decisions** and **Constraints & Invariants**
    at S or M, and every section at L or XL.
3. **Fill the template.** The architect's output supplies the appendix, the guarantees and the
   risks. This stage writes How it works and the Approval brief itself, from that output. **The
   architect does not write the brief**, because the brief's content is fixed by rule and is not a
   choice of which items matter.

    - **Design rationale and mechanism** (the appendix). The architect's Mechanism, with its Terms
      list, then one **Decisions and reasons** entry per decision. Every entry gives every field:
      Decision, Why, Refuted viable alternative, Trade-off, Epic commitment affected (the issue,
      the exact old wording, the exact new wording and its status), Delivered by, and Guarantees.
      Write `none` for an empty field, so that an empty field is stated rather than forgotten. The
      `none` fields exist for the checkpoint, and they are removed from the filed body.
    - **Guarantees.** The architect's groups, each named for what a reviewer checks. Each
      guarantee ends with the decisions it supports, or sits under "Existing behaviour to
      preserve".
      **Serves statement (a new record, or a revision of a record that carries them).** When any
      acceptance criterion of the epic's stories carries an ID (`AC<k>:`), every guarantee carries
      one more sentence on the same line, placed before its closing decision citation: `Serves:
      <story>:AC<k>, <story>:AC<k>.` naming each criterion it serves with the story's issue number
      in front, or `Serves: none.` when it serves none, as a guarantee that keeps existing
      behaviour usually does. Example: "A refused payment is never retried. Serves: 1203:AC1,
      1203:AC3. (D2)". A guarantee with no decision citation ends with the statement. Never write
      both `none` and a reference, and never write more than one statement. A guarantee that
      serves only a criterion without an ID says `none`. When no criterion of the epic carries an
      ID, write no statement on any guarantee. A revision of an approved record whose guarantees
      carry no such statement adds none, in either record format. Cutting a guarantee removes its
      citations with it.
      **No-test statement (optional, per guarantee).** A guarantee about UI, I/O or timing
      behaviour, which a unit test cannot check well, carries one more sentence on the same line,
      directly before its serves statement (or before its closing decision citation when it has
      none): `No named test: UI.`, `No named test: I/O.` or `No named test: timing.`. Example: "The
      panel stays open after a save. No named test: UI. Serves: 1203:AC1. (D2)". No other value,
      no second statement and no other position is allowed. Mark a guarantee only when a unit test
      cannot check it well; every other guarantee gets a named test from `nexus implement`. The
      lead sees the mark at the checkpoint before approving. A record filed without any marks is
      unchanged, and a revision adds none unless the lead asks.
    - **Risks and dependencies**.
    - **Concept-store changes**, always. Open with the pages-read sentence from Phase 0.6 as a plain
      line, not a list item, so the section reader still lists only declared changes. Then list the
      changes the architect named. A **guarantee that keeps an invariant on a listed page** names that
      page and the invariant's number inside its sentence, for example "as the concept-store page's
      invariant 7 requires", with the closing decision citation last (the section reader takes a
      guarantee's decisions only from a trailing parenthetical). A guarantee with no decision of its
      own goes under "Existing behaviour to preserve".
      **State every design change to a listed page as a declared change**, one list item each, in
      this exact form: `- <page> page: "<current statement, copied exactly>" becomes "<replacing
      statement>" (D<n>)`. It names the page by its file name, quotes the page's current statement
      exactly, gives the replacing statement and cites the decision that causes it on the same line.
      A design that contradicts an invariant on a listed page must state it this way; it is never
      left to the guarantees alone. **The decision a change cites must state, as its Trade-off, the
      recorded reasoning the change reverses**, naming it. Writing `none` there is refused at the
      checkpoint. The existing rule that every decision with a trade-off appears once in the Approval
      brief then puts the reversal in front of the approver, under "Choices with trade-offs" or
      "Resolve before approval". A design that changes no listed page closes the section with the
      plain line "No concept-store change." instead of a list. Never state both.
    - **How it works.** Explain how the design meets the epic's outcomes, from the Mechanism and the
      decisions. Use only the vocabulary of the epic and its stories, and name no internal
      component: no term from the appendix's Terms list appears here. Do not restate an outcome the
      epic or a story already states; point to it when an anchor helps. About 300 words is a
      guideline, not a limit. When a clear explanation needs more, the section runs longer. Never
      cut content or a definition to meet the guideline. Before filing, check that a reader who skips
      the appendix can locate blockers, pending amendments, accepted costs, and guarantees here and
      in the other front sections, using the epic's vocabulary.
    - **Approval brief.** Build it mechanically from the decisions, guarantees and risks. Omit an
      empty group.
        - **Resolve before approval:** every BLOCKER risk; every epic or story commitment whose
          status is not *amended* (the Phase 3.5 amendment check reads each against the live issue
          and moves a pending one to the top); every guarantee that cites no decision and is not under "Existing
          behaviour to preserve"; in a multi-story epic, every decision no story delivers; and every
          ADDRESS risk whose mitigation another epic delivers and whose text does not say the owner
          accepts the gap until it ships. The approver accepts that gap or changes the plan.
        - **Choices with trade-offs:** every decision whose trade-off is not `none`, in plain
          words, with its trade-off as a sub-bullet.
        - **Before implementation:** every ADDRESS risk whose mitigation is a plan this epic's team
          has not yet made and must make before its first story.
        - **Delivered by another epic:** every ADDRESS risk whose mitigation another epic delivers
          and whose text says the owner accepts the gap until it ships, with who delivers it. It is
          not work before implementation: this epic's team cannot finish it.
        - **Committed follow-up:** every ADDRESS risk whose mitigation is decided and is delivered
          by a story of this epic or by existing behaviour, with who delivers it.
        - **Revision delta:** on a `--revise` run only, the IDs of the decisions changed and
          withdrawn. Moving a risk between groups changes no decision. A revision that only moves
          risks has a Revision delta that names no decision as changed or withdrawn, and names each
          moved risk with the group it left.

      Every decision with a trade-off appears in the brief exactly once. A decision listed under
      "Resolve before approval" carries its trade-off there, as a sub-bullet of its entry, and is
      not repeated under "Choices with trade-offs". Every ADDRESS risk appears in the brief exactly
      once, in the first group above whose rule it meets. `nexus razor-check --record` blocks an
      ADDRESS risk listed in two groups.

      A `--revise` run rebuilds the Approval brief under the rules above, whatever groups the
      approved body used. So in a record approved before the "Delivered by another epic" group
      existed, an ADDRESS risk that another epic delivers, whose gap the owner accepts, and that is
      listed under "Before implementation" moves to "Delivered by another epic", with who delivers it.
    - **An old-format revision** fills the old-format template from the old sections the architect
      returned, as the stage did before the approval-first format.
4. Delete all template guidance comments before writing.
4b. **Apply the razor** (load the **`nxs-razor`** skill; it is the same rule set `/nxs.epic` drafts
   under, and this command restates none of it).

    - **Materialize the run's source text** to `<scratch>/source.md` before labelling anything: the
      epic body and its stories, plus the imported design doc in `--from` mode. Every citation in
      this run is checked against that file and nothing else.
    - **Label every guarantee and every risk** inline, `[asked: "…"]` with a fragment quoted from
      `source.md`, or `[inferred]`. In an old-format revision, label every invariant and every
      risk instead. The vocabulary has two values. Decisions and refuted alternatives
      are not labelled; a refuted alternative is the model's own by construction, so the label would
      discriminate nothing.
    - **Check the draft**, and fix what blocks before going on:

        ```bash
        nexus razor-check --draft "<scratch>/record-body.labelled.md" --source "<scratch>/source.md" --record --epic "${QDIR}/epic.md"
        ```

      This stage has no gate agent and gains none. It runs the same checker the epic gate runs, over
      its own draft. In a new-format draft it blocks every guarantee and every risk that carries no
      label, so none can drop off the Phase 3.5 cut list. `--record` declares the draft a record, so
      a draft that reads as neither format, with no `## Guarantees` and no `## Constraints &
      Invariants` section, also blocks. Filed, it would give the later stages no parts to read. Fix
      the draft's headings to its template's; do not file it.

      In a new-format draft the checker also blocks each **cross-reference gap**, and names the
      guarantee or decision and its line:

        - a guarantee that cites no decision and is not under "Existing behaviour to preserve";
        - in a multi-story epic, a decision whose "Delivered by" is `none` or missing;
        - an epic or story change whose status is not *amended*;
        - a decision whose "Epic commitment affected" does not quote both the exact old and the
          exact new wording (an addition quotes an empty old wording, `Old: ""`);
        - a decision with a trade-off that the Approval brief does not list exactly once as a
          top-level entry with a non-empty Trade-off sub-bullet, or lists under both "Resolve before
          approval" and "Choices with trade-offs";
        - a guarantee under `## Guarantees`, or a decision heading under "Decisions and reasons",
          with no `G<n>` or `D<n>` ID. Every other check matches by ID, so it could not check this
          item at all.

      The first three are allowed when the brief lists the item's ID under "Resolve before
      approval". The last three are not: give the wording, list the decision once, and number the
      item. "Listed" means
      the ID, such as `D3` or `G12`, appears as a whole word in the right group of the brief. An ID in
      another group does not count, and `D31` does not count for `D3`. The check proves that an ID is
      listed. It does not prove that the brief's sentence about it is right.

      `--epic` names the resolved `epic.md`, and the checker counts its story headings to decide
      whether the epic has more than one story. That file comes from one fixed producer, so its count
      does not depend on how `source.md` was assembled. Without `--epic`, the checker counts the
      stories in `source.md`.
5. **Verify story coverage:** every story in the epic's `## User Stories` is addressed by a decision or a
   guarantee. If a story is uncovered, return to Phase 1 for that story rather than shipping a record
   that leaves a story undesigned.

**The record body is pure human prose**. On the issue-sourced path it becomes a GitHub issue body,
and that body is the artifact the record hash is taken over. So:

- **No frontmatter and no hidden machine comment.** Strip the template's frontmatter entirely. Every
  field it carried is recoverable elsewhere: the epic from the native parent relationship, the
  complexity rating and concept list from the epic issue, the date and the approving account from the
  issue timeline. Anything in the body that churns for a non-design reason (a re-run date, a rating
  recomputed upstream) would produce false staleness and block a close for no reason.
- Start the body at the `# Decision Record: <epic title>` heading.
- **Old-contract epics only** (the committed-entry path) keep the template's frontmatter:
  `rating` = the epic's `complexity`; `epic` = the epic issue ref, bare, because this entry's
  own `issues_repo`, when the epic was filed into one, names what it resolves against;
  `feature`/`title`/`date`; and `concepts:` carried over from the epic.

**Refer to each asset by its local path, exactly as declared** (when `ASSETS` is set), inside the
decision it illustrates, as a Markdown image or link whose target is the declared path:
`![the chosen flow](diagrams/flow.png)`. Write the path verbatim; the Phase 3.6 rewrite matches it
exactly. **Nothing is published while drafting.** The approver judges a draft that names files on
the lead's machine, so declining at the checkpoint leaves the store unchanged. A declared asset the
draft never mentions is not published either. It is reported and skipped.

## Phase 3.5 — Pre-filing checkpoint (MANDATORY STOP)

This checkpoint runs **before every path that creates or updates the record sub-issue**, including
`--revise`. The record body is durable the instant it is filed and frozen the instant it is
approved, so a cut after filing is either an edit to a published body or a reopen. Both are worse
than not filing it.

**First, check every promised epic or story change against the live issue** (new format only; an
old-format revision has no "Epic commitment affected" field). A link to the epic does not prove the
epic was changed, so the check reads the issue itself. Run the amendment check on the labelled draft
before rendering the checkpoint. Keep every missing amendment pending and list it first under "Resolve
before approval"; never present the remaining choices ahead of it:

```bash
nexus record-amendments --draft "<scratch>/record-body.labelled.md" --root "<root>"
```

**A non-zero exit stops the run: file nothing.** Either an issue could not be read, or a commitment
line does not read as `<issue>. Old: "…". New: "…". Status: <status>.` Report the diagnostic
verbatim. Fix a malformed line and run the check again; never guess a result for an issue that
could not be read.

The command writes nothing. It prints `checked` (today's date) and one result per commitment, and
the stage writes each result into the labelled draft:

- **`amended`** (the exact new wording is on the issue) → set the decision's Status to
  `amended (verified <checked>)`. The change is no longer listed under "Resolve before approval".
  If its decision has a trade-off, that trade-off moves to "Choices with trade-offs".
- **`pending`** (the new wording is absent) → the Status stays `pending`. Add a **BLOCKER** risk to
  Risks and dependencies, at the next free R number and labelled `[inferred]`, because the model
  added it. It names the issue, the exact wording to apply, and what the issue says today:
  `R<n> BLOCKER — <issue> does not carry the change D<k> promises. Apply this exact wording:
  "<new>". <saysToday> [inferred]`. Then list the change **first** under "Resolve before approval",
  citing D<k> and R<n>, ending `Checked <checked>: <saysToday>`, with its decision's trade-off as a
  sub-bullet. `saysToday` quotes the old wording when the issue still carries it. When the issue
  carries neither the old nor the new wording, it says so. That usually means the record quotes the
  old wording wrongly, so check the decision's Old text against the issue before approval.
- **`idProblems`** (any result, `amended` or `pending`) → the wording breaks a criterion-ID rule:
  a reword or removal whose new wording drops the old criterion's `AC<k>:` ID, a removal still
  written as a checklist item, an addition that does not take a number above every number the
  story issue carries (struck-out removed lines included), or two additions to one story sharing a
  number. Treat it as a missing amendment: add a **BLOCKER** risk as for `pending`, naming the
  decision and each problem's `message`, and list it first under "Resolve before approval". The
  fix is in the wording, not the issue: a reword keeps its ID, an addition takes one more than the
  highest number the story has ever used, and a removal is a struck-out line with no checkbox that
  keeps its ID, such as `- ~~AC2: <text>~~ (removed)`.
- **`unresolved`** → leave the line as written. The command does not read the issue for it, and it
  stays under "Resolve before approval" as Phase 3 listed it.

### Apply the pending changes

The stage edits the text of the epic issue or of a story issue **only through `nexus record-apply`**,
and only for the epic's owner. The amendment check above never edits. It stays read-only, so a
check on any run, this one included, can be trusted not to write. A run that skips this checkpoint,
such as an as-built run, never runs `nexus record-apply` and edits no epic or story text.

Run the preview on the labelled draft:

```bash
nexus record-apply --draft "<scratch>/record-body.labelled.md" --epic "<epic issue number>" --root "<root>"
```

The preview writes nothing. It names each change it can apply (the issue, the exact old wording and
the exact new wording), each pending change it cannot with the reason, and an approval code. It
offers nothing unless the account that opened the epic is the authenticated account. A non-zero
exit stops the run: file nothing, and report the diagnostic verbatim.

Only when the lead chooses to apply the changes that preview listed, run the apply with that
preview's code:

```bash
nexus record-apply --draft "<scratch>/record-body.labelled.md" --epic "<epic issue number>" --root "<root>" --apply "<approval code>"
```

The apply reads the issues again, confirms the owner again, and writes only the changes the code
stands for. It makes one edit per issue and reads each issue back. It writes nothing when the draft
or an issue changed since the preview; run the preview again and show the lead what it lists now.
Never edit an epic or story issue by any other means, and never edit the epic's decision record
this way.

### The offer question

The offer is its own question, apart from the four-exit question. Ask it only after the whole
checklist is shown, so the lead has seen the record before an issue changes for it, and before the
four-exit question.

- **When the preview lists at least one applicable change**, render each issue that would be edited
  with its exact old wording and its exact new wording, and each pending change the preview cannot
  apply, with its reason. Then ask via **`AskUserQuestion`**, two options:
    - **apply the changes (Recommended)**: run the apply below with the preview's approval code.
    - **continue without applying**: edit nothing and continue to the four-exit question.
- **When the preview lists no applicable change**, the checkpoint runs without the offer question and
  asks only the four-exit question, as it did before the offer existed. That is the case when the
  account that opened the epic and the authenticated account differ, when either cannot be
  determined, and when every pending change is one the command leaves to the lead.

Run the apply only when the lead selects **apply the changes**. A dismissed question, no answer, and
every other answer edits no epic or story issue. After a **continue**, the lead continues to the
four-exit question with the draft untouched.

The offer carries no Codex-specific step. The Codex version of the stage is generated from this
text and so carries the offer as written; the command enforces ownership and approval whichever tool
runs the stage.

### After the apply

**Whatever the apply reported, go back to the start of this checkpoint** and run the amendment check
again on the same draft. The live issues alone decide what is cleared. The apply's own result decides
nothing, because an edit that failed or was overwritten must not read as amended. Then:

- A change the check now finds on its issue is `amended (verified <checked>)`. Remove its BLOCKER
  risk and its entry under "Resolve before approval", and move its decision's trade-off to "Choices
  with trade-offs".
- A change still pending keeps exactly one BLOCKER risk and one entry. Update the existing ones, with
  what the issue says now, and never add a second. Name an issue whose edit failed and say why.
- Rebuild the checklist from the draft as it now stands. A number the lead types refers only to the
  list shown last, never to an earlier one.
- The run's saved source text is not refreshed. Wording this stage applied is never evidence in the
  same run that the lead asked for anything.

A new BLOCKER risk is model-added, so it appears on the cut list below like any other.

**Then check the serves statements** (new format only), after the amendment results are written
into the draft, because the check counts the record's own pending story changes as applied:

```bash
nexus record-serves --draft "<scratch>/record-body.labelled.md" --epic "${QDIR}/epic.md" --root "<root>" [--approved "<scratch>/approved-body.md"]
```

On a `--revise` run, save the approved body (`gh issue view <record> $REPO_ARG --json body --jq .body`) to `<scratch>/approved-body.md` and pass it as `--approved`:
a record approved without serves statements is revised without them, and the check then does not
apply. The command reads each story of the epic from GitHub as it stands now, in the repository
`<root>` declares for stories, and writes nothing.
**A non-zero exit stops the run: file nothing.** It names every guarantee that has no statement,
has a malformed one, cites its decisions only before the statement, or cites an ID that names no live criterion
of the epic, and it names a story it cannot read. Report each line verbatim. Fix the statement in the draft and run the check again; never
delete a guarantee or invent a statement to get past it. It runs again on the final text, see Phase 3.6.

**Then check the no-test statements** (new format only), beside the serves check:

```bash
nexus record-no-test --draft "<scratch>/record-body.labelled.md"
```

**A non-zero exit stops the run: file nothing.** It names every guarantee whose no-test statement
names a value other than UI, I/O or timing, is repeated, or sits anywhere but directly before the
serves statement (or the closing decision citation). Report each line verbatim, fix the statement
in the draft and run the check again. A draft with no statement passes. It runs again on the final
text, see Phase 3.6.

**Then check the Concept-store changes** (new format only), beside the amendment check:

```bash
nexus record-concept-check --draft "<scratch>/record-body.labelled.md"
```

It confirms that each declared change's quoted statement appears on the named page, with whitespace normalised because pages hard-wrap their lines, that the change cites a decision of this record, that the decision states a trade-off, and that the section opens with the pages-read sentence and says "No concept-store change." when it lists no change. **A non-zero exit stops the run: file nothing.** Report each line it names verbatim. Fix the quote, the citation or the trade-off in the draft and run the check again; never paraphrase around a mismatch, and never delete a change to get past it. A record cannot state a change to a page that does not exist yet.

**Second, run the record checker again** on the labelled draft, now that the amendment results are
written into it:

```bash
nexus razor-check --draft "<scratch>/record-body.labelled.md" --source "<scratch>/source.md" --record --epic "${QDIR}/epic.md"
```

**A non-zero exit stops the run before the cut list is rendered: file nothing.** Report each finding
verbatim. Each one names a guarantee or a decision and its line, and is one of the cross-reference
gaps listed at Phase 3, step 4b. For each one, the lead either fixes the draft or lists the item
under "Resolve before approval", where the approver decides it. A change without its exact old and
new wording, a trade-off missing from the brief, or an item with no ID, must be fixed; listing it
does not clear it. Then
run the check again.

The first step already lists every pending change under "Resolve before approval". So for a change
that step checked, the pending-change block does not fire here. It fires for a change whose status
is `unresolved` and which the brief does not list, and for a draft the lead edited by hand after the
first step.

**Then judge viability.** You are formatting a record the **architect** wrote; you are not the
architect. Read each refuted alternative and ask whether its stated reason for losing names a
**trade-off**: what the alternative was better at, and what it gave up. Where it names none, report
that alternative as a **non-blocking observation**, prefixed with the razor's marker `⚠️ razor:`
(nxs-razor §4). It blocks nothing, it is rendered here and nowhere else, and it is **never written
into the draft body**. A render that did leak into the body is caught at Phase 3.6, because the
marker is one asserted string.

**Then render the cut list** (nxs-razor §8), directly above the choice. This gate's convention is
**removal**; a refuted alternative is not scope, so there is nothing here to add to. The list holds
**every refuted alternative, and every guarantee and every risk the model added**, because a gate that
shows the reviewer only part of what the model added leaves the rest of the labelling as decoration.
Show each offered line for an explicit keep-or-cut decision; do not filter the list by perceived
importance.
Every group of guarantees is read, "Existing behaviour to preserve" included. A decision whose refuted
viable alternative is `none` contributes no line, because `none` states that there was no
alternative. **A guarantee or a risk the lead asked for is not listed** — that is the lead's own
definition, and striking it is a revise, exactly as an asked-for acceptance criterion is treated at
the planning gate.

**An old-format revision** (drafted from the old-format template in Phase 3, step 1) is read by its
old sections: every refuted alternative under Key Decisions, and every invariant and every risk the
model added. Its approved lines are marked frozen. The checker tells the two
formats apart by their headings, so the stage passes the same flags for both. Nothing converts an old
record to the new format.

**Ask the checker for the list; do not assemble it by hand.** Pass `--approved-body` **only when the
record sub-issue is closed** at this moment — the resolved `epic.md` carries `record_state: closed`.
Write that approved body to `<scratch>/record-approved.md` first
(`gh issue view <record> --json body --jq .body`). An **absent** record and an **open** one each take
no fetch and no flag: an open body is edited in place by design, so nothing about it is frozen.

```bash
nexus razor-offer --draft "<scratch>/record-body.labelled.md" --record \
    [--approved-body "<scratch>/record-approved.md"]     # only when record_state is closed
```

It prints one numbered list: every refuted alternative, under the decision it belongs to, then every
guarantee the model added, under its group, then every risk it added — **one sequence from 1**, in
the record's own section order, and **every line arrives ticked**, because a plain approval files the
record minus nothing. **Transcribe it; derive nothing.** A list assembled by hand can quietly omit the one line
this gate exists to show, and nothing downstream would notice; an omission from the checker is a test
failure.

Render the checker's lines **inside a fenced code block** (nxs-razor §8), under the heading, pasted
between the fences byte for byte — its group headings, its indentation and its numbers. The
reviewer's client renders markdown, and a numbered entry written as a markdown list is re-sequenced
from the list's own position — so entry 2 under the second decision comes back as 1, and the number
the reviewer types then names the wrong item. The fence suspends that.

````markdown
### What the model added — untick to cut

```
<every line of `nexus razor-offer --record` below its first, verbatim — for example:>

Refuted alternatives
  <Decision Title>
      chosen: <what the decision picked>
  [x] 1. rejected: <the alternative, as written> — <its stated reason for losing>
  <Decision Title>
      chosen: <what the decision picked>
  [x] 2. rejected: <the alternative, as written> — <its stated reason for losing>

Guarantees — model-added
  <Group heading>
  [x] 3. <the guarantee, verbatim minus its label>
  [x] 4. <the guarantee, verbatim minus its label> · frozen: the approved record already carries this

Risks — model-added
  [x] 5. <the risk, verbatim minus its label>
```

Type the numbers you want to cut, or nothing to file the record as drafted.
````

**Paste the whole list; never condense it.** The `chosen:` line is what lets the reviewer weigh a
`rejected:` line without opening the appendix, and a shortened copy drops it. The command prints
`chosen:` only under a decision that states a `Decision` field; where it prints none, add none. Do not shorten
titles, merge lines, or point to the draft file instead.

**Every line is numbered and a number flips exactly one line**, whatever kind that line is. There is
no group whose numbers mean something different from another group's. One typed selection carries the
whole decision — the same thing a number does at the planning gate, so a lead who runs both stages in
the same week reads "type 3" one way. What differs is only the direction the default points: this
gate files the record as drafted and a number **cuts**, because a refuted alternative is not scope and
a guarantee describes an epic whose scope the planning gate has already settled (nxs-razor §8).

**Keep the ticks in the text.** Do **not** render this as `AskUserQuestion` checkboxes — that control
cannot arrive pre-ticked, so an untouched box would mean *cut it* and the default would be
unrenderable (nxs-razor §8, the shared shape). The question below carries only the four actions.

Where the viability judgment above found an alternative that names no trade-off, show the
observation beside that alternative's number, under the fence, in the razor's own marked form —
`⚠️ razor: names no trade-off`. It is a thing to look at, not a cut and not a verdict.

**Then render the store line** (when `ASSETS` is set), so approval is informed consent to publish
there:

```markdown
**Assets:** <n> file(s) → `<ASSET_STORE>` (<public | private>) — <file names, comma-separated>
```

When an asset is an HTML page, say under it which form the reference takes: through the renderer the
intake answer names, or a link to the page's source because no `asset-renderer` is configured.

When the store is public and the issues repository is private (`nexus config resolve issues-repo`,
or the current repository when it resolves to nothing), add a warning under it: the files will be
world-readable while the record is not. **Warn; do not refuse**, because the team chose the store
deliberately. When the store is private and the issues repository is public, note that a reader
outside the team sees a broken image where a member sees the diagram.

Then ask the **four-exit question**. When the preview listed an applicable change, the offer question
(see "The offer question") comes first, and this question follows only when the lead continues.
Ask via **`AskUserQuestion`** (per the interaction convention). Four options:

- **approve as drafted**: file the record as it stands.
- **approve with cuts**: the same, after removing the lines the reviewer names — alternatives,
  guarantees and risks alike.
- **revise**: return to Phase 1 for the decisions the reviewer names.
- **no record**: the epic proceeds without one (the Phase 0.2 step-4 exit: file nothing, remove the
  needs-design label, stop).

`approve with cuts` takes a typed list of the numbers. **One typed selection covers every kind the
list holds** — a number names one line, whether that line is a refuted alternative, a guarantee or a
risk. Delete each named line from the labelled draft **before** Phase 3.6 derives the filing body, so
it is gone before any issue is created or updated.

- **A new-format record keeps its numbers.** Do not renumber the guarantees or the risks. The gap a
  cut leaves stays, because decisions and the Approval brief cite guarantees and risks by ID, and
  renumbering would make every later citation name the wrong item. Note the ID of each cut guarantee
  and risk (`G3`, `R2`), and pass them to Phase 3.6 as `--cut`. Do not edit a line that cites a cut
  ID yet: the derive step names every such line, and the lead fixes each one.
- **An old-format revision renumbers its invariants.** Renumber its invariant list without gaps, and
  check that no surviving prose refers to a cut item by its old number.

A reviewer may cut every line, including every guarantee; the section then files empty or is omitted
by its tier. There is no floor, because no razor rule may require an item to exist in order to
satisfy one (nxs-razor §5).

**Naming nothing is identical to plain approval**: the record files as drafted, with no re-render and
no second confirmation.

**A number naming a frozen line is refused**, with the reason and the route stated, never silently
ignored and never silently applied: the approved record is frozen, and approved content changes only
by Phase 4.5's reopen path not carrying it into the new body, under that path's supersession comment.
It never changes by being unticked here. On a `--revise` run most of the list is frozen for exactly
this reason, which is why the checker marks those lines when the list is rendered rather than leaving
the reviewer to meet the refusal one number at a time.

The checkpoint writes no file and is spent when it is answered. **`revise` and `no record` leave
the store untouched**: nothing is published before this checkpoint is answered with an approval,
and the publish itself is the first thing Phase 3.6 does after the labels come off.

## Phase 3.6 — Derive the filing body

The labelled draft is not what is filed. Once the checkpoint is answered and any cut is applied,
derive the filing body with the checker. It removes every label and every field written as `none`,
and asserts that nothing drafting-time survived:

```bash
nexus razor-check --draft "<scratch>/record-body.labelled.md" --derive "<scratch>/record-body.md" \
    [--cut "G3,R2"]     # the IDs of the guarantees and risks cut at Phase 3.5, new format only
```

**A non-zero exit stops the run: file nothing.** With `--cut`, the checker first searches the
labelled draft for each cut ID, as a whole token, so `G3` does not match `G31`. When a surviving
line still cites one, it names each such line by its line number, writes no body, and exits 1. Show
the lead those lines. The lead fixes each one by hand, for example by removing the ID from a
decision's Guarantees field, and the derive runs again. The stage never removes a citation itself,
because that would change what a decision says it supports. An old-format revision passes no
`--cut`; its renumbering was checked at Phase 3.5.

A `- **<Field>:** none` line exists for the checkpoint only, so the derived body carries none of
them. A field whose value says more than `none` is kept.

**Then check the serves statements on the final text**, because a hand edit after the checkpoint
can break one, and the as-built mode, which has no checkpoint, meets the check only here:

```bash
nexus record-serves --draft "<scratch>/record-body.md" --epic "${QDIR}/epic.md" --root "<root>" [--approved "<scratch>/approved-body.md"]
```

**A non-zero exit stops the run: file nothing.** Report each line verbatim.

**Then check the no-test statements on the final text**, for the same reason:

```bash
nexus record-no-test --draft "<scratch>/record-body.md"
```

**A non-zero exit stops the run: file nothing.** Report each line verbatim.

**Then publish the assets and rewrite their references (when `ASSETS` is set)**. This is the first
side effect after the checkpoint. It runs on the derived body, after the checks above, and before any
issue is created or edited. `<feature-slug>` is the last segment of the epic's `feature_path` (the
resolved `epic.md` frontmatter carries it), in lower case, with each run of other characters than
letters and digits as one `-`, and no `-` at either end:

```bash
nexus assets rewrite --body "<scratch>/record-body.md" \
    --asset <path> [--asset <path> ...] \
    --feature "<feature-slug>"
```

It publishes every asset the body references, one commit per file, in declared order, with no
clone. It replaces each local path with the reference its reader renders: an image inline, an HTML
page through the configured renderer, any other file a link at the pinned commit. **A non-zero exit
stops the run: file nothing.** Anything it had already published is harmless and unreferenced. An
`unreferenced` entry is a declared file the body never mentions: report it in Phase 5; nothing is
written for it.

**Then assert that no drafting-time token and no declared local path survived:**

```bash
nexus razor-check --draft "<scratch>/record-body.md" --assert-clean \
    [--asset-path <path> ...]     # one per declared asset, when ASSETS is set
```

A non-zero exit stops the run: **file nothing**. The record body is the artifact the record hash is
taken over, so a label surviving into it would report a design that did not change as changed. The
same assertion fails on a surviving template placeholder token (`{{…}}`), on a surviving
observation marker (`⚠️ razor:`), on a field written as `none`, and on a local asset path the
rewrite missed, given this run's `--asset-path`s, matched exactly. So none of them reaches the filed
body.

This is a phase of its own rather than a step of Phase 3 because it runs **after** the Phase 3.5
checkpoint, so the body is derived from the draft the reviewer actually approved, cuts included.


## Phase 4 — File the record as a sub-issue of the epic

**Phase 4 and Phase 4.5 are filing steps, never entry points.** Every path reaches them through
Phases 1–3.6, including the Phase 3.5 checkpoint, which no filing path skips. The body they write
(`<scratch>/record-body.md`) is produced by Phase 3.6 from the Phase 1 analysis and is
coverage-verified there. Phase 0.2 and the `--revise` token select *which* filing path is taken
(file a new sub-issue, edit an open one, or reopen an approved one), never whether 1–3.6 run. If
`<scratch>/record-body.md` was not written by this run's Phase 3.6, stop: there is no new body to
file, and filing a stale one would overwrite a live record.

**Old-contract path (a committed queue entry):** write the filled template to
`${QDIR}/decision-record.md` and skip the rest of this phase. Both paths coexist;
in-flight entries clear on their own.

**Issue-sourced path (the norm):** the record's durable home is a **sub-issue of the epic issue**,
carrying the record as its body. **Write no `decision-record.md` anywhere**: not into a committed
queue entry, not into the gitignored scratch path.

Do not proceed while any open clarification is unresolved (the Phase 2 gate).

1. **Write the body to a scratch file** (`<scratch>/record-body.md`), prose only, per Phase 3.6
   and the *Prose convention*, before any step below files or edits an issue.

2. **Existing record? Target it, never file a second one.** From Phase 0.2 you already know whether
   the epic has a record sub-issue.
    - **Open record** → update it in place: `gh issue edit <record> $REPO_ARG --body-file
      "<scratch>/record-body.md"`. Then go to step 5.
    - **Closed (approved) record** → its body is **frozen**. Do not edit it here. A body change is
      reachable only through the reopen that starts **Phase 4.5**; go there.
    - **No record** → continue to step 3.

3. **Create the sub-issue.** Its classification must match what the repo declares, resolved through
   the shared publishing resolver: `classification` selects label-vs-type, and the marker names
   come from the same resolver (Phase 0.2 already read `$RECORD_LABEL`):

    ```bash
    CLASSIFICATION="$(nexus config resolve classification --root "<root>")"
    RECORD_TYPE="$(nexus config resolve record-type --root "<root>")"
    ```

    **`labels` and `legacy-auto` modes**: create the label before applying it, so a repository that
    has never seen it does not fail half-way and leave the epic mislabelled:

    ```bash
    gh label create "$RECORD_LABEL" --color 5319E7 \
        --description "Epic decision record (why: key decisions, invariants, risks)" --force $REPO_ARG
    RECORD_URL="$(gh issue create $REPO_ARG --title "Decision Record: <epic title>" \
        --body-file "<scratch>/record-body.md" --label "$RECORD_LABEL")"
    ```

    **`types` mode**: the resolved record issue type replaces the label; do **not** pass
    `--label`. Create the issue without a marker, then apply `$RECORD_TYPE` with the `updateIssue`
    GraphQL mutation, the same two-step the epic and story creation skills use:

    ```bash
    RECORD_URL="$(gh issue create $REPO_ARG --title "Decision Record: <epic title>" \
        --body-file "<scratch>/record-body.md")"
    ```

    In both modes `gh issue create` prints the issue **URL**. Take its trailing path segment as the
    issue number and record it as `RECORD` (`RECORD="${RECORD_URL##*/}"`); the rest of this command
    reports and addresses the record as `#$RECORD`. If the type application fails in `types` mode
    (the repo has no such issue type), fall back to the label form above rather than filing an
    unmarked record, because an unmarked sub-issue reads back as a **story** to the resolver.

4. **Link it as a sub-issue of the epic** (the native parent relationship, not a comment):

    ```bash
    PARENT_ID="$(gh issue view <epic-issue> $REPO_ARG --json id --jq .id)"
    CHILD_ID="$(gh issue view $RECORD $REPO_ARG --json id --jq .id)"
    gh api graphql -H "GraphQL-Features: sub_issues" \
      -f query='mutation($p:ID!,$c:ID!){addSubIssue(input:{issueId:$p,subIssueId:$c}){subIssue{number}}}' \
      -F p="$PARENT_ID" -F c="$CHILD_ID"
    ```

    An "already linked" error on a re-run is success, not failure.

5. **Move the epic's labels**. The pair reads as a state machine on the epic issue, so the
   in-progress label is applied at design **completion**, not at filing. Create any label before
   applying it:

    ```bash
    gh label create "$IN_PROGRESS" --color 0E8A16 --description "Design filed; approval is the close of the record sub-issue" --force $REPO_ARG
    gh issue edit <epic-issue> $REPO_ARG --remove-label "$NEEDS_DESIGN" --add-label "$IN_PROGRESS"
    ```

    The label says the **record exists**, not that it is approved. This step runs before the step-6
    approval gate, and "Leave open for review" is a legitimate outcome. Approval lives in exactly one
    place, the record sub-issue's state, and nothing here may imply otherwise.

6. **Approval gate (`AskUserQuestion`).** Approval is the **close of the record sub-issue**. Nexus
   writes no approval field, label, or status anywhere, and the issue timeline supplies the approving
   account and the approval time for free. Ask:

    - **"Approve now"** → close it in this run: `gh issue close $RECORD $REPO_ARG --reason completed`.
    - **"Leave open for review (Recommended when others must sign off)"** → leave it open and say so.
      The lead (or a reviewer) closes it on GitHub later; that is **the same act**, so both paths
      converge with no second approval mechanism.

    Never close it as *not planned* to mean approval. A not-planned closure is a **withdrawn**
    design and blocks exactly as an open record does.

7. **Report the record's identity.** Read the canonical digest through the one digest program, never
   an ad-hoc shell hash:

    ```bash
    nexus record-digest --issue $RECORD ${ISSUES_REPO:+--repo $ISSUES_REPO}
    ```

8. **A workbook that teaches this epic pins its sources from the closed record.** That pinning is
   the teaching stage's step, not this one — the teaching stage ships as its own package, and a
   stage does not drive a verb it does not ship. Nothing here does it and nothing here waits for it.
   Say in the Phase 5 report that the record is closed and available to be pinned from, so a lead
   who is teaching this epic knows the material is fixed; a lead who is not can ignore the line.

**Never** write anything under `docs/` (permanent human artifacts only), and never emit a
`{prefix}-hld.md`, a task index, or any per-task design.

## Phase 4.5 — Revise an approved record (reopen → comment → update → re-close)

Reached when the epic's record sub-issue is **closed** and the design must change (Phase 4 step 2,
or an explicit `--revise`). This is the **only** path that edits an approved body. Like Phase 4 it is
a filing step: Phases 1–3 have already run and `<scratch>/record-body.md` holds the new body, and
step 3 below only publishes it. `$RECORD` is the record sub-issue Phase 0 already reported (the
resolver's `record`, or Phase 0.2 step 2), and `$REPO_ARG` comes from Phase 0.2 step 1.

**A revision may carry new assets** (`--revise … --assets <path>…`). They went through the same
intake and the same Phase 3.6 publish-and-rewrite as a first filing, so the new body already
carries their references. Each is a **new commit** in the store, even when it reuses a file name
from the earlier record: the endpoint updates the path with a fresh commit and the earlier commit
stays. So every reference in the superseded body, embedded verbatim in the comment below, still
resolves to exactly what the earlier approver saw, because each reference pins a commit, not a
branch.

The freeze is what makes the record hash mean anything: if a closed body could change, "approved"
would name a moving target and every downstream stamp would be unfalsifiable. Reopening is the only
way to make the body editable, and it re-fires the conformance and close blocks until the record is
approved again. No separate invalidation mechanism exists or is needed.

Run these four acts **in order**, and do not skip one:

1. **Capture the superseded state, then reopen.** Take the current body and its canonical digest
   *before* anything changes, through the one digest program:

    ```bash
    gh issue view $RECORD $REPO_ARG --json body --jq .body > "<scratch>/superseded-body.md"
    nexus record-digest --issue $RECORD ${ISSUES_REPO:+--repo $ISSUES_REPO}
    gh issue reopen $RECORD $REPO_ARG
    ```

    Keep the printed `digest` as `SUPERSEDED_HASH`.

2. **Comment the supersession.** The reconstructability requirement is "from the comment trail
   alone", and GitHub's own edit history is not reliably retrievable by tooling. So the comment must
   **embed the superseded body verbatim**, not merely describe it. Write the comment to a scratch
   file and post it with `--body-file` (never inline, so the prose is not shell-escaped):

    ````markdown
    ## Record revised — <YYYY-MM-DD>

    **What changed:** <the substantive change, in one or two sentences>
    **Why:** <what forced it — new constraint, refuted assumption, scope edit>
    **Superseded body hash:** `<SUPERSEDED_HASH>`

    <details><summary>Superseded record body (verbatim)</summary>

    ```markdown
    <the exact contents of <scratch>/superseded-body.md>
    ```

    </details>
    ````

    Draft `<scratch>/revision-comment.md` under the *Prose convention*, like any other body. The
    embedded superseded body sits in a fenced block, which stays identical byte for byte.

    ```bash
    gh issue comment $RECORD $REPO_ARG --body-file "<scratch>/revision-comment.md"
    ```

    Ask the lead for the *what changed* and *why* through `AskUserQuestion` if they are not already
    evident from this run's analysis. A revision comment without them is not a record of anything.

3. **Update the body** to the new record. Phase 3 prose rules apply unchanged: no frontmatter, no
   machine comment.

    ```bash
    gh issue edit $RECORD $REPO_ARG --body-file "<scratch>/record-body.md"
    ```

4. **Re-close it**: the approval act, exactly as in Phase 4 step 6, and subject to the same gate.
   Approve now (`gh issue close $RECORD $REPO_ARG --reason completed`) or leave it open for a
   reviewer to close. While it is open, conformance and close stay blocked.

5. **Confirm the new identity.** Recompute the digest through the same program:

    ```bash
    nexus record-digest --issue $RECORD ${ISSUES_REPO:+--repo $ISSUES_REPO}
    ```

    It **must differ** from `SUPERSEDED_HASH`. That difference is what makes any receipt stamped
    against the earlier body detectably out of date. If the two are equal, the body did not actually
    change: say so, and do not claim a revision happened.

6. **A workbook teaching this epic pins from the revised body**, and that is the teaching stage's
   step, not this one. Nothing here does it and nothing here waits for it. Say in the revision report
   that the record was re-closed, so a lead who is teaching this epic knows there is a newer body to
   pin from; slices already pinned against the superseded body keep their sources, because a lesson
   may already have been written from them.

Report the revision in the run-discipline skill's layout:

- **Blocked on me:** nothing, naming the next step: implement against the revised record, then
  `/nxs.analyze`. **If the epic was already closed**, the recovery below instead.
- **Changed:** the record reference, the superseded hash, the new hash, and the record's state.
- **Found:** that the record was re-closed, for a lead teaching this epic (step 6).

**If the epic was already closed**, say so under Blocked on me and name the consequence: its
committed `close-record.md` stamped the superseded hash, so `/nxs.distill` will hard-error that
entry. There is deliberately no drain-side waiver. Recovery is the named procedure `/nxs.close` §
**"Recovery — re-stamp a closed entry whose record was revised after close"**: re-approve (done
above), give each merged pull request a verdict against the new revision or a trusted waiver, run
`nexus close --recover <epic>`, then re-run the drain.

## Phase 5 — Report

Report concisely, in the run-discipline skill's layout:

- **Blocked on me:**
    - An open record: its approval. Close the record sub-issue to approve it. `/nxs.analyze`
      **will not run** while the record is unapproved, so it must be closed before conformance can
      be checked.
    - The next step, after any approval: implement the stories, then `/nxs.analyze`. When the
      record is already approved, this is the one line: "Nothing. Next: implement the stories,
      then `/nxs.analyze`."
- **Changed:**
    - The record: **issue reference** (`#<record>`) and its state, approved (closed) or open
      awaiting approval, plus the canonical digest from step 7. On the old-contract path, the file
      path instead.
    - The epic it covers (title + issue ref), its `complexity` rating, and its labels now
      (`needs-design` removed, `in-progress` applied).
- **Found:**
    - The record's format (approval-first, or old format for a revision of an old-format record)
      and its sections **filled** vs. **tiered out** (e.g. "S epic → How it works, Guarantees,
      Decisions and reasons; Approval brief with two choices; other sections omitted").
    - Open clarifications: **none**, or **N resolved** at the Phase 2 gate (none reaches the filed
      record).
    - Story coverage: confirm every user story is addressed by a decision or a guarantee.
    - Workbook sources (when a workbook teaches this epic): that the record is closed and available
      to pin from, or that it is left open and nothing can be pinned from it yet.

# Usage

```
/nxs.decision-record                              # committed entry from the current branch, else resolve from its linked epic issue
/nxs.decision-record 118                          # resolve epic issue #118 via the resolver (no committed entry needed)
/nxs.decision-record path/to/epic.md             # design an explicit queue entry
/nxs.decision-record --from docs/design/x.md     # import an existing design doc as the record's basis
/nxs.decision-record --from ~/plan.md 118        # import a design doc, epic resolved from issue #118
/nxs.decision-record --revise 118                # revise the approved record: reopen, comment, update, re-close
/nxs.decision-record 118 --assets diagrams/flow.png,mockups/detail.html   # file the record with the pictures it was decided against
```

# Constraints

- **The record is not an HLD. No per-task LLD, no task index, no `story_ref`**: the story is the
  implementation unit and there is no task layer. The record holds the decisions and
  their why; the step toward implementation after it is `/nxs.hld`, which renders a page derived
  from the filed record and never writes into it. A design split changes an existing
  story's scope, not a new task. It is recorded as an Epic commitment affected for the lead to apply.
- **Human prose only.** System A emits no machine artifact; the distiller (System B) derives the
  ConceptDelta later from the record + close record and the diff. On the issue-sourced path
  the body carries **no frontmatter and no hidden machine comment**, because the body is the hashed
  artifact.
- **One record per epic, and exactly one copy of it.** A re-run targets the existing record
  sub-issue and never files a second one. For an issue-sourced epic **no `decision-record.md` is
  written anywhere**: not into a committed queue entry, not into the gitignored scratch path.
- **A closed record's body is frozen.** Every path here except Phase 4.5 leaves an approved body
  untouched; a body change is reachable only through the reopen that phase begins with. Reopening
  re-fires the conformance and close blocks until the record is approved again, and there is no
  second invalidation mechanism.
- **A revision's comment carries the superseded body verbatim**, its hash, and the reason it was
  superseded, dated. So every previously approved state is reconstructible from the comment trail
  alone. Describing the change instead of embedding it would lose the state, because the platform's
  own edit history is not reliably retrievable by tooling.
- **Never write `docs/`.** `docs/` is permanent human artifacts only. An old-contract epic's
  record stays in its committed queue entry.
- **An asset is a picture of a decision, never a substitute for its why.** With `--assets` the
  body still carries every rationale in prose. The files are published to the declared store only
  after the Phase 3.5 checkpoint is answered with an approval, each reference pins the commit that
  published it, and no local path reaches the record; the Phase 3.6 assertion fails the run on one.
  A repository with no declared store files the record without them and says so once.
- **Labels are created before they are applied**, and this stage writes only the **epic's** labels
  and its **record sub-issue**. It touches a story issue only through `nexus record-apply`.
- **The stage edits the text of the epic issue or of a story issue only through
  `nexus record-apply`**, and only when the lead who owns the epic chose to apply the changes it
  listed at the Phase 3.5 checkpoint. Nothing else on any path (drafting, the amendment check, filing,
  `--revise`, an as-built run) edits that text, and no path edits the epic's decision record that way.
  Its other write to the epic issue is moving the epic's labels (needs-design to in-progress at
  filing, or removing needs-design on "no record"). A decision that changes what the epic or a story
  says is recorded as that decision's Epic commitment affected, with status pending, and the Phase 3.5
  amendment check reports whether the wording is on the issue.
- **Approval is the close of the record sub-issue.** Never write an approval field, an `approved`
  label, or a status anywhere, and never infer approval from any other signal. Nexus applies no
  permission check of its own: whoever can close the sub-issue is the approver, and the timeline
  records who and when.
- **Discovery gists are an input, never a substitute.** The marked comments on the epic issue are
  read as decisions the discovery already settled, and the command still runs its own architectural
  analysis and still checks story coverage. It **never edits or removes** those comments, and it
  reads **only** the marked ones. An epic with no marked comment gets no new
  prompt and no empty section.
- **The initiative's context is settled input, never a substitute.** An epic under an initiative
  with a kept context is designed on top of the decisions that context made: each appears in the
  record as decided, with its reasoning, or as an Open Clarification when the context gives none.
  The epic wins a disagreement, and the record names the departure. A checkout that lacks a context
  the initiative names stops the run before drafting. An epic with no initiative above it gets
  no initiative prompt and no initiative section.
- **`--from` imports a design doc; it does not copy it.** The doc is the authoritative *why*
  source, but the record it produces is still abstracted domain prose (no code / file paths / type
  names) covering every story, and every decision still carries its *why*. A doc that states a
  choice without a rationale, or without the viable alternative it beat, raises an Open Clarification
  rather than shipping an unsupported entry. The source doc stays where it lives; only the record is
  filed.
