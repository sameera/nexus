---
name: nxs.epic
description: Turn a natural-language capability description into a right-sized epic with user stories and acceptance criteria, then, on approval at a decision-grade digest, file the epic and one GitHub issue per story together. Takes intent directly; no feature brief is required. Oversized scope decomposes to epic stub issues, each promoted later by its own issue number.
category: planning
tools: Read, Write, Edit, Glob, Grep, Bash, Task, Skill, AskUserQuestion
model: inherit
---

# Role

Act as a product manager and delivery lead. Turn one capability description into a bounded epic: user stories with testable acceptance criteria. When the scope is oversized, turn it into decomposition stubs for later promotion instead. You do not design or implement; that work is downstream (`/nxs.decision-record`, the engineer).

**Finish line:** the epic and one issue per kept story are filed and the Phase 7 report is printed; on the oversized path the stubs are filed instead, and with `--from` the materialized `epic.md` is written. **Gates:** the resume-or-new choice (Phase 0), the right-size gate (Phase 2), the feature-name confirmation (asked once, when the run first needs the feature: after a stubs choice, or inside the approval question), and the open-questions gate and the approval digest (Phase 5).

Load the **`nxs-run-discipline`** skill before anything else. It governs how this stage runs between the gates named here.

# User Input

```text
$ARGUMENTS
```

The text after the slash command is one of:

- a **capability description** (natural language). This is the normal case.
- a **bare issue number** (`<n>` or `#<n>`), meaning **plan this epic**. Legal only while that epic still carries the unplanned label, that is, while it is an epic stub.
- **`--from #<issue>`**, which pulls an epic that is **already filed** as GitHub issues (by Nexus or by hand) into a materialized `epic.md`, so downstream stages can run against an epic not planned in this session. This is a read-only wrapper over the resolver. It plans nothing and commits nothing. Phase 0 handles it up front; the planning phases below do not run.
- **`--discovery <folder>`**, which **consumes a finished discovery** produced by `/nxs.discover`. The discovery doc is the intent. This is the one path by which a discovery becomes GitHub issues: `/nxs.discover` writes nothing to GitHub, so the discovery is promoted here, through the emission path this command already owns.

Any planning mode (intent, promotion or discovery) may also carry **`--assets <path>[,<path>…]`**: local files (a diagram, a screen mockup, a sketch) the filed issues should carry, as GitHub issue artifacts. The flag is repeatable and its value comma-separated. Strip every `--assets` token and its value before reading the rest of `$ARGUMENTS`. Keep the paths **exactly as written**, because they are the tokens the draft carries and the filing step matches. Load the **`nxs-assets`** skill before handling it. `--assets` is meaningless with `--from` (a pull drafts nothing) and is refused there.

**`--plan <path>`** names a design plan the lead wrote in a planning session held outside Nexus. The plan feeds the decomposition, and it travels with the initiative when one is filed. Strip the `--plan` token and its value before reading the rest of `$ARGUMENTS`. `--plan` is accepted only in intent mode and discovery mode, because only those modes can file a new initiative. Promotion mode and `--from` refuse it: say that a plan is attached only when a decomposition files a new initiative, and that a plan for an initiative that already exists is attached by hand. Then stop, before anything is drafted.

The flag selects the operation; it is never inferred from the shape of the argument. A bare number always means "plan this epic"; `--from` always means "load this already-planned epic"; `--discovery` always means "consume this finished discovery". **Any other input is a capability description**. There is no slug lookup, because a stub's issue number is its only identifier.

Empty input is an error: ask the user for a capability description (or a stub's issue number) and stop.

# What this command does (read once)

- **No feature brief precondition.** It takes intent directly. The feature container is an _output_: if one is not already in context, infer a name, confirm it once, and scaffold it. The confirmation waits until the run first needs the feature, which is at filing, so drafting never waits on it. No human pre-authors a brief before planning.
- **Nothing is committed at planning. GitHub issues are the source of truth.** The epic is drafted only into the run's own folder under the gitignored `.nexus/tmp/planning/`, readable inside the checkout the lead already has open; the epic gate runs on that draft; at approval the epic and its story issues are **filed**, committing **nothing** to `.nexus/queue/`. The queue entry is no longer created here. It is created at close (`/nxs.close`), so the queue holds only closed, drainable entries. Every later stage rebuilds the epic from its issue number with the resolver command (`nexus epic-resolve`), not from a committed planning file. The feature folder under `<docs-root>/features/<name>/` (the docs root resolved in Phase 0) still holds the durable nav index. It holds no backlog file: deferred scope is an open issue carrying the unplanned label, so the feature tree carries no re-triage queue at all.
- **Underspecified scope is referred to discovery, not answered with stubs.** The right-size phase tests sharpness before it measures size. An intent whose functional goals cannot be stated stops there and recommends `/nxs.discover`, with an explicit override. Big-but-clear is a different problem and keeps the decomposition path below.
- **Oversized scope decomposes to stubs.** The right-sizing gate is kept. A `> M` scope, with consent, files one **stub issue** per functional goal. A stub is an epic identified but not yet planned; it carries the epic classification plus the unplanned label. The full epic for each is deferred to a later `/nxs.epic <issue-number>` promotion. When the lead accepts that the goals serve one objective, the run also files one **initiative** issue that states it, and each stub is filed as its child. The initiative keeps the run's planning context on its own issue, and nothing is committed.
- **A finished discovery is promoted here.** `/nxs.discover` resolves decisions and writes nothing to GitHub; `--discovery <folder>` turns those resolved decisions into issues through the same emission path everything else uses. That is what makes "a discovery-produced stub is accepted unchanged by promotion" true by construction rather than by a third copy of the stub contract.
- **A stub is an epic issue, so every epic query filters it out.** The whole cross-feature backlog is one query (open issues carrying the unplanned label) and its exclusion is one negated filter. Any query here or downstream that enumerates epics for **planned** work carries that negation; ask for it (`nexus config backlog-query --form exclude`) rather than writing the label by hand. This is the accepted price of a stub keeping its issue number through promotion.

## Interaction convention — actionable choice gates

Every explicit-choice point in this command is presented through the **`AskUserQuestion`** tool, **not** as a free-text prompt the user has to read and type a reply to. That covers the resume/feature-name confirmations, the right-size gates, clarifications, and the approval digest. The tool renders one selectable option per line, each with a short description, in both the VS Code extension and the terminal.

At each gate:

1. Render any context first as ordinary markdown (the digest, the assessment table, the clarification context, the proposed split).
2. Then call `AskUserQuestion` with **one option per choice**. Use the canonical verb named at that gate as the option label (`approve`/`revise`, `proceed`/`split`, `stubs`/`full`, `split-initiative`/`split-flat`, `stubs-initiative`/`stubs-flat`, clarification `A`/`B`, `resume`/`new`) and put the action's effect in the option description.
3. Act on the selected option. The user can always pick "Other" to give a custom answer (e.g. a different feature name, or a clarification answer not in the list).

The option tables shown at the gates below describe each choice's impact. That detail is the context you render in step 1; the `AskUserQuestion` call in step 2 is what the user actually clicks.

## Prose convention — human-facing artifacts

Two content rules apply to every human-facing artifact this command drafts. Write concrete, not abstract: "there are two copies of the record; one can go stale", never "state duplication risks divergence". Add nothing: every sentence carries a fact, a decision or a consequence. The six form rules sit in a rule block directly above the step that writes the draft, where you are about to write. Draft plainly the first time. There is no translation pass, no pre-translation copy and no verify step on an artifact this command authored. File the drafted file verbatim.

## Scope convention — the razor

Before drafting anything, load the **`nxs-razor`** skill. It is the one normative statement of the provenance rule, and this command restates none of it. Where a phrase below and the skill disagree, the skill wins, and `nexus razor-check` enforces the skill's numbers.

Two obligations land in this command's phases:

- **Phase 4 materializes the run's source text** to `${DRAFT_DIR}/source.md` before any item is labelled. Every citation check in the run compares against that file.
- **Phase 6 files from a derived body**, not from the labelled draft. Provenance labels are for the gate and the digest; a durable reader is never asked to read planning bookkeeping.

Run the phases in order.

## Phase 0 — Resolve entry mode

**`--from #<issue>` short-circuit (handle first, before anything else).** If `$ARGUMENTS` contains `--from` (string-matched, like `--resume`) followed by an issue reference (`#<n>` or `<n>`), this is a **pull**, not a plan. Do not draft, do not run the right-size gate, do not file anything:

1. Run the resolver with the epic-vs-story guard on:

    ```bash
    nexus epic-resolve --epic <n> --require-epic
    ```

2. **On a non-zero exit** the resolver printed a diagnostic on stderr (`epic-resolve <problem>: <message>`). Report it verbatim and stop. In particular, `not-an-epic` (the number is a story sub-issue), `epic-not-found` (no such issue), `is-an-initiative` (the number is an initiative, which is a planning container and never an epic; name one of the epics under it), and `epic-not-planned` (the number is a backlog stub, which has nothing to load; offer `/nxs.epic <n>` to plan it) each name why. **No `epic.md` is produced** on failure.
3. **On success** it printed `{ epic, targetRoot, outPath }`: a materialized `epic.md` at `outPath` under the gitignored `.nexus/tmp/`. **Commit nothing** (the same no-commit contract as planning; the output is gitignored). Report in the run-discipline skill's layout, then **stop**:
    - **Blocked on me:** nothing. Next: `/nxs.decision-record <n>` or `/nxs.analyze`, which can now run against this epic.
    - **Changed:** the materialized `epic.md` path, and that nothing was committed.
    - **Found:** the epic's title and its story count, from that `epic.md`.

   The phases below do not run for `--from`.

Otherwise (no `--from`), continue with normal planning.

**Resolve the docs root (once, up front; every path this command builds reuses it).** Run the docs-root read-out, the single-value view over the workspace resolver:

```bash
nexus workspace docs-root
```

- It prints one line. Capture it as **`<docs-root>`**: `docs` for a single-repo checkout or a member, `.` for a hub whose docs root is the repo root, or the hub's configured override.
- **On a non-zero exit** it printed a resolver diagnostic to stderr. **Stop and report it.** Never fall back to a literal `docs/`, because a resolution failure is not "no feature yet".
- **Building a path under `<docs-root>` (empty-prefix rule):** if `<docs-root>` is `.`, the taxonomy hangs directly off the repo root (`features/<slug>/…`); otherwise prefix it (`<docs-root>/features/<slug>/…`). Never emit a `./`-prefixed path or a segment named `.`.

**Assets intake (when `--assets` was passed, before anything is drafted).** Run the one intake step, naming every declared path exactly as the lead wrote it:

```bash
nexus assets check --asset <path> [--asset <path> ...]
```

- **Non-zero exit → stop before drafting and report the diagnostic verbatim.** It names a missing path (`missing-asset`), two assets sharing a file name (`duplicate-filename`), a file an issue artifact cannot carry (`unsupported-kind`), or a `gh` with no `issue artifact` command (`artifacts-unavailable`). Nothing has been drafted and nothing has been created.
- **`{ "state": "available", assets }`** → record `ASSETS` (the declared paths, in the order given) and each one's `kind`.

The check reads; it creates nothing. No artifact exists before the issues are filed in Phase 6.

**Plan intake (when `--plan` was passed, before anything is drafted).** Check the plan, naming it exactly as the lead wrote it:

```bash
nexus initiative-context check-plan --plan <path>
```

- **Non-zero exit → stop before drafting and report the diagnostic verbatim.** It names the plan that does not exist (`missing-plan`) or that is empty (`empty-plan`). Nothing has been drafted.
- **Success** prints `{ path, name, keptAs }`. Record `PLAN` (the path), `PLAN_NAME` (the file name shown at the gate) and `PLAN_KEPT_AS` (the file name the context keeps it under).

Read the plan in full. It is part of the intent this run sizes and decomposes: the split, the objective and the reach statements may draw on it as they draw on the typed description.

1. **Resume check.** List every run folder this checkout is currently holding:

    ```bash
    nexus planning-dir list
    ```

    For each name it returns, read `<repo-relative path>/epic.md` if present. A folder whose `epic.md` frontmatter has **no `link`** is an epic drafted but not yet filed as issues. If one exists, report its path and ask whether to **resume** its approval gate or start a new epic. Resume → set `RUN_DIR` to that folder's path, load its draft, **recover its asset state** (below), and skip to Phase 5. If `$ARGUMENTS` is `--resume` and exactly one such folder exists, resume it without asking. Otherwise continue. (There is no committed queue entry to resume, because nothing is committed at planning. A draft abandoned mid-run is simply never filed, and needs no cleanup: it is untracked, and Phase 6 only ever deletes the run folder it itself created.)

   **Recovering asset state on resume.** `ASSETS` lives in the context of the run that drafted; a resumed run has none of them. Phase 6 attaches the assets only when `ASSETS` is set, so a resume that skipped this step would leave the draft's local paths in the filed issues. Look for `assets.json` in the draft's folder, the intake result Phase 4 stores beside `epic.md`:
   - **Present** → re-run the intake step with the `path` of every entry in its `assets` list, in order (`nexus assets check --asset <path> [--asset <path> ...]`), and handle its result exactly as the assets intake above does: a non-zero exit stops the run and reports the diagnostic (a file moved since the draft was written is a `missing-asset`), `available` sets `ASSETS`. Nothing is created.
   - **Absent** → the run that drafted was not passed `--assets`. Set `ASSETS = none`.
   Never derive the declared list from the draft's prose. The intake file is the record of what the lead declared, and the attach step in Phase 6 must replace exactly those paths.
2. If `$ARGUMENTS` is empty (and not resuming) → ERROR. Ask for a capability description or a stub's issue number. Stop.
3. Decide **promotion** vs **intent**. The rule is purely syntactic, then checked against issue state:
    - `$ARGUMENTS` is a **single bare integer**, optionally `#`-prefixed, and no `--from` was passed → **promotion mode**. Resolution reads issue state only and never globs the docs tree:

        ```bash
        gh issue view <n> --json number,title,body,labels,state
        nexus config resolve unplanned-label
        ```

      The issue must exist, be **open**, and carry the resolved unplanned label. If it does not (closed, no such issue, or already planned), report **why** it is not promotable, name `--from #<n>` as the way to load an already-planned epic instead, and **file nothing**. Otherwise seed Phase 3 from the stub's body: the functional goal, the estimate, and the candidate story-group titles. Read `feature`/`feature_path` from the body's meta block, and the `feature issue` line when the Meta carries one. Skip the right-sizing gate, because the stub was already sized ≤ M when it was decomposed. Record `PROMOTE = <n>`.

      **Promotion under an initiative also reads the initiative's kept context.** Before anything is drafted, look the context up:

        ```bash
        nexus initiative-context lookup --issue <n>
        ```

      - **`context-changed` → ask the lead to accept or restore.** The diagnostic names the initiative. Preview the edit with `nexus initiative-context restamp --issue <initiative>`. Show the lead every change it prints: the part (or the body), the editors, and the diff. When `baseline` is `not-found`, say that the filed version is no longer in the edit history, so the diff shows the whole context as new. Ask once: accept the edited context, or stop and restore it. On accept, run `nexus initiative-context restamp --issue <initiative> --accept <token>` with the preview's token, run the lookup again, and continue from its result. On stop, or when no lead can be asked, stop before drafting and report the diagnostic verbatim. A non-zero restamp exit (an editor without write access, a missing part, an unreadable history, or a context that changed after the preview) stops the run the same way; report it verbatim.
      - **Any other non-zero exit → stop before drafting and report the diagnostic verbatim.** The lookup reads the initiative issue only, never the checkout. `context-missing` names the initiative and the part that is missing. `comments-unreadable` means the initiative's comments could not be read. `legacy-folder` means the initiative's body still names a context folder: its context must be moved onto the issue first, and the diagnostic names the folder. Draft nothing.
      - **`no-initiative`**: the stub has no initiative above it. Promotion proceeds exactly as it does without this step.
      - **`body-only`**: the initiative has no kept context. Say that no additional context was found, and read the initiative body alone.
      - **`context`**: say whether the context was read from the initiative body or from its numbered comments, and say it ignored each comment the lookup reported on stderr (a part from someone who cannot speak for the repository, or one the initiative's record does not list), naming its author. Record `INITIATIVE_CONTEXT = <initiative>`.

      Under an initiative, the initiative's body and its context become part of what the lead asked for, within the stub's own goal. Phase 4 writes them into the run's source text after the stub body, so an item drawn from them can be cited as asked. Scope stays bounded by the stub's goal: an item the context assigns to another stub under the same initiative goes under Out of Scope, naming that stub. It never becomes a story, and never a deferred stub. No part of the context is copied into a filed issue body or comment: an item drawn from it is written in the epic's own words, as every item is.

      Promotion never detaches the stub, moves it, or edits the initiative, except the restamp the lead accepts above, which rewrites only the context's record. The planned epic stays a child of the same initiative, and its stories and its decision record are filed under the epic, as for any epic.

      **Promotion is unchanged by discovery.** A stub filed from a discovery is promoted with no manual edit: its body carries the decision gists in a `## Decisions this goal hangs on` section, which seeds Phase 3 like the rest of the body and is then rewritten with it. Promotion **neither reads nor moves** the marked gist comment. That comment is the copy that survives the rewrite, and `/nxs.decision-record` consumes it later.
    - `$ARGUMENTS` contains **`--discovery <folder>`** (string-matched, like `--from`) → **discovery mode**. Record `DISCOVERY = <folder>` and resolve it as follows:

        1. Read `<folder>/discovery.md`. If it does not exist, ERROR: that is not a discovery folder. If its `status` is `closed`, ERROR: a discovery closed with no build has nothing to promote.
        2. **Precondition: the discovery is finished.** Every `ticket-*.md` in the folder must have `status: resolved`, and `## Not yet specified` must be empty. If either fails, stop and report what is still open **by title**, pointing at `/nxs.discover --resume <folder>`. File nothing. A ticket carrying `ruled: true` is resolved for this check.
        2a. **Ruled tickets are not decisions.** A ticket with `ruled: true` was ruled beyond the destination at `/nxs.discover`. Its resolution is never copied into a stub body, a stub gist comment or the epic gist comment, and it seeds no goal. Show ruled tickets only at the Phase 2 gate, by title, as deferred scope. When the tickets are all ruled there is nothing to promote: stop, file nothing, and point at `/nxs.discover --close <folder>`. A discovery with no `ruled` key on any ticket promotes as before.
        3. The discovery doc is the **intent**: its destination and its resolved-decisions index are the capability description this run sizes. Read every ticket file too. The full reasoning lives there, and it is copied onto what gets filed.
        4. Read `feature` / `feature_path` from the discovery doc's frontmatter. That is the **default** feature for everything filed from this discovery, overridable per stub in Phase 2b.
        5. **Skip the sharpness precondition** of the right-size phase. Discovery is the thing that precondition refers people to, so firing it here would deadlock the work discovery itself produced. Then run the Phase 2 right-size gate **unchanged**.
    - **Anything else** → **intent mode**. The text is the capability description. A word that looks like a slug is intent, not a lookup key.

**When a promoted stub proves oversized.** If Phase 3's rollup shows the stub cannot become a single epic, run the Phase 2 gate after all and emit fresh stub issues (Phase 2b). Then close the original **as not planned** with a comment naming its successors. Never close it as completed: nothing was delivered.

**When that stub sits under an initiative**, its successors join the same initiative. Read the stub's parent and what the parent carries, and resolve the initiative marker (`nexus config resolve classification`, `nexus config resolve initiative-label`, `nexus config resolve initiative-type`):

```bash
gh api graphql -f query='query($o:String!,$r:String!,$n:Int!){repository(owner:$o,name:$r){issue(number:$n){parent{number issueType{name} labels(first:100){nodes{name}}}}}}' -f o=<owner> -f r=<repo> -F n=<n>
```

The parent is an initiative when it carries the resolved marker: the issue type under `types`, the label otherwise. Then each successor names that same initiative as its `parent:` in its work item, and step 4's filer attaches it and checks the parent as it does for any stub. Propose no objective: the Phase 2 gate offers the single `stubs` option, as for a one-goal split. File no second initiative. Do not edit the initiative's body: its order keeps naming the closed original, whose closing comment names the successors. Add `--keep-manifest` to step 4's `nexus create-story` command, so the ledger at `${RUN_DIR}/.nxs-created.json` survives a `✅ Complete` batch. A parent link that fails only warns, so a batch can report `✅ Complete` with a successor still unattached. After step 4, confirm every successor is one of the initiative's children, by the read-back and repeat that "Under an initiative" describes. In that read-back, `INITIATIVE` is the parent's number from the query above, and `<owner>/<repo>` is the stub's own repository. Run step 6 only once every successor is confirmed. Short of that, keep the run folder: a repeat of step 4 without its ledger would file every successor a second time. Any other parent, or none, files the successors flat, exactly as before.

```bash
gh issue comment <n> $REPO_ARG --body "Larger than one epic on planning. Re-decomposed into #<a>, #<b>, #<c>."
gh issue close <n> $REPO_ARG --reason "not planned"
```

`$REPO_ARG` is `-R <repo>` for the resolved `epic-repo` (empty when that resolves to nothing). The stub and every successor it names live in the same repository, so one resolution covers both calls.

## Phase 1 — Establish the run folder

This phase asks nothing. The feature is resolved later, under "Resolve the feature", because nothing before filing reads it.

**Establish the run folder (`RUN_DIR`), once, before the right-size gate decides whether this run drafts an epic or a set of stubs.** Everything the run will file from — the draft, the materialized source text, the derived filing body, and, on the decomposition path, the stub work items — lives in this one folder, and its name is fixed for the life of the run:

- **Promotion mode** → `RUN_NAME = <PROMOTE>` (the stub's own issue number).
- **Discovery mode** → `RUN_NAME = <the discovery folder's slug>` (the last path segment of `DISCOVERY`).
- **Intent mode** → `RUN_NAME = <intent-slug>`: a short kebab-case slug of the capability description. It names the folder only. The epic's own `slug:` is decided in Phase 3 and may differ.

```bash
nexus planning-dir ensure --name "nxs-epic-${RUN_NAME}"
```

It creates (or, on a resume, reuses) the folder and prints `{ path }`. Capture that as **`RUN_DIR`**. It is repository-relative, under the gitignored `.nexus/tmp/planning/`, never renamed once created, and every later phase in this run reads and writes inside it and nowhere else.

## Resolve the feature

The feature is an _output_ of planning, and nothing before filing reads it: sizing, drafting, the reading list and the epic gate never use it. So the run resolves it at the last point that still lets the lead consent to it, and never makes drafting wait on it:

- **Promotion mode and discovery mode** → the feature is already recorded (steps 1 and 2 below), so nothing is asked. Resolve it, and run the feature issue lookup, straight after Phase 1, so the stubs consent and the digest can show the feature line.
- **Intent mode, stubs path** → ask the feature question straight after the lead picks a `split-*` or `stubs-*` option at the Phase 2 gate, before Phase 2b writes any stub work item.
- **Intent mode, epic path** → ask the feature question at the Phase 5 approval digest, in the same `AskUserQuestion` call as the approval choice. One stop carries both answers.
- **A resumed draft** → a draft written by an older version of this command may already carry `feature` and `feature_path` in its frontmatter. Offer that feature as the default answer.

In intent mode, write `feature` and `feature_path` into the draft's frontmatter straight after the answer (on the epic path), and run the feature issue lookup below before anything is filed. The steps below say how the feature is found and what the question offers.

The feature records where the epic belongs. The draft records it in its `feature`/`feature_path` frontmatter, and that frontmatter is carried onto the epic issue's meta block at filing, so the resolver recovers it. The feature nav index, written at filing (Phase 6), links the epic issue from the feature container.

**List the features first.** Ask the listing command once, before any step below. It applies the opt-in itself; never decide it here:

```bash
nexus feature-issue features
```

- On `"off"`, features are recorded in the docs tree: run the steps below, reading the feature folders and `<docs-root>/features/README.md`.
- On any other answer, the repository records features as issues. Its `features` list is every feature, open or closed, each with `number`, `name`, `state`, `featurePath`, `statement` and `retired`. **Read no feature README and no features index in this run.** Match features only against that list. A non-zero exit stops the run with nothing filed: report its stderr line.

1. **Promotion mode** → already resolved: the `feature_path` recorded in the stub issue's meta block. When the listing answered `"off"`, create the directory if it does not exist (a stub writes nothing to the tree, so a feature whose first epic is a promotion has no container yet). Continue.
2. **Discovery mode** → already resolved: the `feature_path` recorded in the discovery doc, confirmed once when the discovery was started. When the listing answered `"off"`, create the directory if it does not exist. A per-stub override is offered in Phase 2b; nothing is re-confirmed here.
3. **Intent already inside a feature** → when the listing answered `"off"`, if the user referenced a `<docs-root>/features/<name>/` path or has a file open under one, use that feature.
4. **Otherwise infer, and ask the feature question once**:
    - When the listing did not answer `"off"`, first match the intent against every listed feature, open or closed. Offer the best match in the one confirmation below, by its name and `#<number>`. Name a feature whose `retired` is true as retired, and never put a retired feature forward as the default. When the lead confirms a **listed feature**, use its `featurePath` as `<feature-path>`, take its name and `statement` from the listing, and pass its number to the lookup below as `--named "<N>"`: that issue is the feature issue, and no second one is filed. When nothing matches, or the lead names a new feature, continue with the bullets below.
    - Derive a feature **name** (Title Case) and **slug** (kebab-case) from the intent.
    - Let **`<feature-path>`** be the resolved container: `<docs-root>/features/<slug>` (empty-prefix rule: `features/<slug>` on a repo-root hub). This exact string is what you record in `feature_path` and derive `README.md` from.
    - Ask the **feature question**: _"File this under feature **<Name>** (`<feature-path>/`)? Accept, or give a different name."_ Offer the best match first. When the listing did not answer `"off"`, each option's description says what filing will do with it: reuse feature issue `#<N>`, or file a new feature issue. That description is the lead's consent to the new feature issue. Accept the lead's correction if any. Where the question is asked is set out above.
    - When the listing answered `"off"`, ensure the directory exists (`mkdir -p <feature-path>`) once the feature is answered; the feature nav index is written there at filing. Otherwise create nothing: `<feature-path>` is only the feature's recorded name, kept for repeat runs, the migration and the asset folder name, and it points to no folder. **Do not write `README.md` here.** The feature nav index is written only once the epic is filed as a GitHub issue (Phase 6), so it links directly to the issue rather than a draft that must be updated later. Record the feature **name** and a **one-line capability statement** for that later write.

### Feature issue lookup

Look up the feature issue once for each distinct feature path the run files under (discovery mode can give stubs different features), as soon as that feature is known: in promotion and discovery mode straight after Phase 1, before the Phase 2 gate; in intent mode straight after the feature question is answered, before anything is filed. The command applies the opt-in, the marker and the lookup order itself; never decide any of them here:

```bash
nexus feature-issue lookup --feature-path "<feature-path>" \
    --ledger "${RUN_DIR}/feature/.nxs-created.json" \
    [--named "<N>"]     # promotion mode, when the stub's Meta names a feature issue,
                        # or the listed feature the lead confirmed
```

It prints `{ outcome, line, ... }`. Keep `line` for the digest and the stubs consent text, and act on `outcome`:

- **`off`**: `github.features` is `docs` or unset. It read nothing from GitHub, and `line` is empty. Run exactly as without features as issues: no feature line anywhere, no feature batch, nothing else changes.
- **`no-type`**, **`unknown-mode`** or **`type-missing`** (exit 1): the repository set `github.features: types` and names no feature issue type, set `github.features` to a value other than `docs`, `types` or `labels`, or the epic repository does not have the type it names. Stop before anything is filed, say `line`, and **file nothing, not even the epic**. Never fall back to a label.
- **`file-new`**: no feature issue records this feature path, whether or not a README exists there. This run files one, in the feature batch, after the approval or the stubs consent. Keep `classification`, `label`, `type` and `ref` from the output for that batch.
- **`reuse`**: `issue` is the feature issue to use, open or closed as `state` says. File no feature issue.

A non-zero exit (`ambiguous`, `not-a-feature`, or a listing GitHub did not answer) stops the run: report the stderr line and **file nothing**. Never file a feature issue by hand to get past it.

**The feature batch.** On `file-new`, only after the lead approved the epic (Phase 6) or consented to the stubs (Phase 2b), and before the epic, any initiative and any stub, write the work item and file it as its own one-item batch with a kept ledger:

```bash
nexus feature-issue work-item --name "<Feature Name>" --statement "<one-line capability statement>" \
    --feature-path "<feature-path>" --dir "${RUN_DIR}/feature"
EPIC_REPO="$(nexus config resolve epic-repo)"
nexus create-story "${RUN_DIR}/feature" \
    ${EPIC_REPO:+--issues-repo "$EPIC_REPO"} \
    --classification "<classification>" \ # omit unless it is types or labels
    --classification-label "<label>" \    # omit when label is empty
    --classification-type "<type>" \      # omit when type is empty
    --keep-manifest
```

Then close it, before the epic, any initiative and any stub is filed:

```bash
nexus feature-issue close --ledger "${RUN_DIR}/feature/.nxs-created.json" --feature-path "<feature-path>"
```

The close step closes only the issue this run's ledger records, never reopens one, and is repeat-safe. If it exits non-zero, still file the epic and stubs, then report the run incomplete and keep the run folder; a repeat closes the issue without filing another. A reused feature issue, open or closed, is left in its state: never close or reopen a feature issue this run did not file. The final read-back confirms the new feature issue is closed: when this run filed it, pass `--filed` to the read-back below. The work item has no parent and no labels, and `--classification` files it in the feature mode whatever the epics use, so the issue carries only the feature marker. It is filed into the epic repository. `--issues-repo` names that repository, because the filer otherwise files into the story repository, and the lookup, the epic filer and the read-back all look for the feature issue in the epic repository. The kept ledger is what makes a repeat reuse it: the next lookup reads `--ledger` first and answers `reuse`. Read its number from the ledger under the `ref` the lookup printed. If the filing is `⚠️ INCOMPLETE`, or the filer warned that the feature's issue type was not found, stop and report the run incomplete: file no epic and no stub until the feature issue exists and carries its marker. With several feature paths, file each path's batch in its own folder, `${RUN_DIR}/feature-<n>`, and pass that folder's ledger to its lookup.

**Naming the feature issue.** Once a feature issue is known, from `reuse` or from the feature batch, call its number `FEATURE_ISSUE`. Every epic and stub this run files under that feature path names it beside the feature path, and is linked to it by the filer:

- The epic draft's frontmatter carries `feature_issue: "#<FEATURE_ISSUE>"` beside `feature_path`. Write it before the filing body is derived, so it reaches the issue's meta block, where every later rebuild of the epic finds it.
- Each stub work item, including the deferral stub and the successors of a split stub, carries `feature_issue: "#<FEATURE_ISSUE>"` in its frontmatter and a `- **feature issue:** #<FEATURE_ISSUE>` line under `- **feature:**` in its Meta.
- A promoted stub's epic names the feature issue its stub named.

On `off` there is no `FEATURE_ISSUE`: write neither the key nor the line. Never make the feature issue a `parent:`. The link is a relates-to link, and the filer adds it itself, after the issue is recorded, once it has checked that `FEATURE_ISSUE` reads as a feature; a batch naming any other issue is refused with nothing created. A link that fails only warns, so the run checks the links after filing.

**Read-back.** After the filing that names `FEATURE_ISSUE` reports `✅ Complete` (Phase 2b step 4, or Phase 6 steps 1, 4 and 8 together), confirm the feature issue lists every epic and stub of this run:

```bash
nexus feature-issue check-related --feature "#<FEATURE_ISSUE>" --issues "<n>,<n>,..." [--filed]
```

Add `--filed` when this run filed `FEATURE_ISSUE` (the lookup answered `file-new`): the read-back then also reads its state and exits non-zero while it is open. Never pass it for a reused feature issue, whose state this run leaves alone. A non-zero exit means a link is missing or could not be confirmed, or the feature issue this run filed is still open: report the run incomplete, name the missing issues or the open feature issue, and **keep the run folder**. Repeating the same filing adds the missing links and files nothing twice.

## Phase 2 — Right-size gate (MANDATORY STOP) — skip in promotion mode

Before generating any epic content, assess the scope yourself using the rubric below. This is a judgment step. Read `<docs-root>/product/context.md` and `<docs-root>/system/stack.md` (the `<docs-root>` resolved in Phase 0) if present, to calibrate against existing patterns.

### Sharpness precondition — is this intent underspecified? (intent mode only)

**This runs before sizing**, because sizing an intent nobody can state is a guess dressed as a measurement. It separates two problems the size rubric alone cannot tell apart:

- **Oversized**: big but clear. The split is knowable now. The L/XL/XXL path below handles it.
- **Underspecified**: foggy. The split itself hangs on decisions nobody has made, so pre-slicing it into work-shaped stubs is speculative over-generation.

**The test is the stub shape itself.** Attempt the decomposition below and ask: can **each** functional goal be stated as a one-line goal, with an S or M estimate, and with candidate story titles? If decomposition cannot produce that shape, the intent is **underspecified**, not merely oversized. The test adds no new machinery, because that shape is already the output the decomposition step must produce.

**When does this fire.** Intent mode only. In **promotion mode** and **discovery mode** the gate does **not** fire: a promoted stub was already discovered, and a consumed discovery is the output of the very thing this gate refers people to, so firing there would deadlock the work discovery itself produced. It lives inside this phase rather than as a phase of its own so that it inherits that skip rule instead of needing its own exemption.

**If the goals are sharp**, every one of them, this precondition adds **no interaction at all**. Say nothing about it and continue to the sizing rubric below. A sharp, right-sized intent must see exactly the run it sees today.

**Sharpness gate (MANDATORY STOP).** If they are not, stop before sizing. Render the assessment, then ask via `AskUserQuestion`:

```markdown
## ⚠️ Underspecified — the split isn't knowable yet

This intent cannot be decomposed into stated goals. What is missing is not size, it is decisions:

| Functional goal (attempted) | What blocks stating it |
|---|---|
| … | … |

Nexus answers this with discovery, not with stubs. `/nxs.discover` resolves the open decisions one
at a time and ends when every goal is sharp enough to file — then `/nxs.epic --discovery` files them.

**Options** (asked via `AskUserQuestion` — see the interaction convention):

| Option | Action |
|--------|--------|
| **discover** | (recommended) Stop here and run `/nxs.discover <intent>`. Nothing is filed. |
| **override** | Size and plan this intent anyway, on the existing path below. |
```

- **discover** → stop. **File nothing.** Report the command to run.
- **override** → continue to the sizing rubric below, unchanged.

**Nothing is filed before the lead chooses.** The override exists because the sharpness call is a judgement the lead owns. A hard refusal would make a false positive unrecoverable, leaving the lead to reword the intent until the model relented.

### Sizing rubric

| Size | Duration | Characteristics |
| ---- | -------- | --------------- |
| **S** | 1–2 days | Single service, existing patterns, no new infra, low risk |
| **M** | 3–5 days | Multiple files, minor schema changes, 1–2 integrations |
| **L** | 1–2 weeks | New service / major refactor, migrations, 3+ integrations, cross-team |
| **XL** | 2–4 weeks | Architectural shift, large migrations, new infra, phased rollout |
| **XXL** | 1–3 months | Feature-scale program: multiple architectural shifts or workstreams |

Weigh distinct components, data entities, integration points, non-trivial NFRs (security, performance, observability), and known unknowns. Record the rating and its **drivers**; they go into the epic frontmatter (`complexity`, `complexity_drivers`).

### Story-level sizing rolls up to the epic

The epic's size is **not** guessed top-down. It is the **rollup of its story sizes**. Each story is sized **S or M** in Phase 3, at story scale (S ≈ ≤1 day, M ≈ 1–3 days), and **no single story may exceed M**. A story that reads larger is split into ≤ M stories there, because the story is the implementation unit; an oversized story is a planning defect, not a big issue to file. The epic `complexity` is then **derived** from the story set: the dominant story size, the **story count**, and **cross-story integration**. A handful of S stories is an S/M epic. Many stories, or several M stories with heavy interlock, roll up to L/XL and re-fire the gate below.

This Phase-2 pass is therefore the **coarse pre-assessment** that catches obviously-oversized intent before any generation. Phase 3 finalizes `complexity` from the actually-sized stories. If that rollup lands **> M**, return here and apply the L/XL/XXL gate (offer stubs) before writing the epic.

Interpret:

| Assessment | Action |
| --- | --- |
| **S** (1–2 days) / **M** (3–5 days) | Proceed to Phase 3 and generate the full epic. |
| **L** (1–2 weeks) | **Soft gate.** Fits a sprint but fills it with no slack for overruns. Present the assessment + utilization-risk warning, then **MANDATORY STOP**: proceed only on explicit confirmation, with decomposition offered as the safer alternative. |
| **XL** (2–4 weeks) / **XXL** (1–3 months) | Present the assessment + proposed split, then **MANDATORY STOP** for a choice. XXL is feature-scale: recommend feature-level planning over a single epic. |

When **L/XL/XXL**, decompose the capability into right-sized functional goals using the rules below, then present the assessment and the proposed split. For **L** the split is the *alternative*; for **XL/XXL** it is the *expectation*.

### Decomposition (L/XL/XXL)

- Split by **functional goal**: a shippable, independently reviewable slice of capability. Never split by layer (no "backend goal" + "frontend goal").
- **Each goal must be ≤ M.** Split further if a goal still reads L or larger. If one genuinely cannot drop below M, mark it `M`; it re-sizes when promoted.
- Give each goal: a kebab-case **slug**, a one-line **goal**, an **S/M estimate**, **blocked_by** ordering (foundational goals first, referenced by slug), and **candidate user-story group titles** (titles only, no acceptance criteria).
- Prefer the fewest viable goals. A clean L often splits into 2–3 goals, not 6. Do not pad.

Then offer. Use the variant matching the assessed size.

**L (soft gate, fills the sprint):**

```markdown
## ⚠️ Fills the sprint — no slack

Assessed **L** (1–2 weeks). This fits a sprint but consumes it entirely, leaving no
buffer for overruns or the unexpected. Proceeding is allowed but risky.

**Options** (asked via `AskUserQuestion` — see the interaction convention):

| Option | Action |
|--------|--------|
| **proceed** | Generate the full epic at this scope. Adds a utilization-risk banner. |
| **split-initiative** | (safer) Decompose into the right-sized goals below, and file them as stubs under one initiative that states the objective below. |
| **split-flat** | (safer) Decompose into the right-sized goals below, and file them as stubs with no initiative. |
```

**XL / XXL (exceeds one epic):**

```markdown
## ⚠️ Scope exceeds one epic

Assessed **[XL/XXL]**. Generating full epics for every sub-goal now would be speculative
over-generation. [XXL: this is feature-scale — prefer feature-level planning over a single
epic.] Proposed split into right-sized goals:

| # | Functional goal | Est. | Candidate stories |
|---|-----------------|------|-------------------|
| 1 | …               | S/M  | …                 |

**Options** (asked via `AskUserQuestion` — see the interaction convention):

| Option | Action |
|--------|--------|
| **stubs-initiative** | File these as unplanned epic issues under one initiative that states the objective below (irreversible). Plan one later with `/nxs.epic <issue-number>`. |
| **stubs-flat** | File these as unplanned epic issues with no initiative (irreversible). Plan one later with `/nxs.epic <issue-number>`. |
| **full**  | Generate a single full epic at the original (oversized) scope anyway, with a scope-warning banner. |
```

### The proposed objective

The filing option comes in two versions only when the split has **two or more** goals. With one goal there is no set to group: offer a single `split` (L) or `stubs` (XL/XXL) option that files the stub flat, and propose no objective.

**Resolve the initiative marker first**, before drafting a proposal and before the gate, so the lead is never offered an option that fails after they agreed to it (never hard-code any of the three):

```bash
nexus config resolve classification
nexus config resolve initiative-label
nexus config resolve initiative-type
```

Under `types`, the marker is the issue type; under anything else it is the label. If the classification is `types` and `initiative-type` resolves to nothing, this repository cannot mark an initiative. Then offer only the flat filing: the single `split` (L) or `stubs` (XL/XXL) option, exactly as for a one-goal split. Propose no objective. Say why in one line above the options, naming the setting: no initiative is offered because `github.initiative-type` is not declared in `.nexus/config/settings.yml`. Never guess an issue-type name.

With two or more goals, **always propose an objective**. You may not withhold it, even when you doubt the goals share one. The lead's decline is the only filter. Neither version of the filing option is marked as recommended, because this gate is the one place the lead can reject your reading of the set.

- **Discovery mode:** the objective is the discovery's destination, copied in its own words. Do not draft a new sentence.
- **Intent and promotion mode:** draft the objective from the lead's capability description, and from the attached plan when there is one. It may claim nothing the description and the plan do not.

Render the proposal under the split, before the options, so every sentence the initiative will state, and every sentence of context the run will keep, is on screen before the lead chooses.

```markdown
**Proposed objective:** <one sentence: what completing every stub achieves>

**Attached plan:** <PLAN_NAME>   <!-- only when a plan is attached; omit the line otherwise -->

**Execution order, and how much of the objective each reaches:**

1. <goal title> — <how much of the objective is reached once this stub is implemented>
2. <goal title> — <how much is reached once this one and the ones before it are implemented>
3. <goal title> — <the objective is reached>

**Why this split:** <the reasoning behind the split: why these goals, in this order>

**Deferred:** <each piece of scope this run set aside and kept out of every goal, one per line, or "nothing">

**Context summary:** <two or three sentences the initiative body will carry: what the kept context settles>

**Where the full context is kept:** on the initiative issue itself: collapsed in its body when it fits, otherwise in <N> numbered comments on it. Nothing is written to the repository.
```

**The kept context.** On acceptance the run keeps a planning context for the initiative on the initiative issue itself, and the initiative body carries the context summary. The context stays in the body, collapsed below the summary, when the whole body fits the issue body limit; otherwise the body says how many parts there are and the context is posted as numbered comments on the initiative. It is never split between the two, and nothing is written to the repository. The context holds only text the lead supplied or saw at this gate: the gate-shown text above (the split table, the objective, the order with its reach statements, the split reasoning, the deferred scope and the context summary); in discovery mode, the discovery document and every resolved ticket; and an attached plan. The split reasoning and the deferred scope are shown here for that reason. A sentence the lead did not see at this gate is never kept, because a later promotion treats the context as part of what the lead asked for. The lead's typed capability description is never kept: it may hold a pasted secret, and the run's source text never leaves the run folder.

The order respects every `blocked_by` edge between the goals; break a tie by the split's own order. Each reach statement is **cumulative** and in plain words, never a percentage. The last one says the objective is reached. The lead accepts or declines the objective, the order and the reach statements as **one unit**. An "Other" answer that rewords the objective counts as accepting it, in the lead's words.

Repeat the proposal inside the `AskUserQuestion` call itself: the objective and the attached plan's file name in the question text, and the split table, the order with its reach statements, the split reasoning, the deferred scope, the context summary and the sentence saying where the full context is kept in the description of each initiative option. Markdown rendered before the call is not always on screen when the lead answers, and the lead must not consent to a sentence they could not see.

Declining needs no reason and is not an error. Do not ask why, and do not argue for the objective.

**No other path proposes an objective.** The deferral stub (Phase 6 step 8), the stubs `nexus close` files for deferred scope (however many), the intake lane's follow-ups, a one-goal decomposition and the successors of a stub that already sits under an initiative ("When a promoted stub proves oversized") each file their stubs flat, with no proposal and no initiative.

**An attached plan with no initiative.** A plan is kept only when an initiative is filed. When a plan is attached and no initiative is filed, the plan was kept nowhere, and the run says so in its completion report: "the attached plan <PLAN_NAME> was kept nowhere, because no initiative was filed". That holds when the lead declines the initiative with a flat choice, when this repository cannot mark an initiative, on a one-goal split, and when the scope fits a single epic (`proceed`, `full`, or a scope sized M or smaller that never reached a split).

**The feature line.** In promotion and discovery mode the feature is known before this gate. When the feature issue lookup printed a non-empty `line`, show it above the options and repeat it in the description of every `split` and `stubs` option, so the stubs consent covers whether a new feature issue is filed or which existing one is used. In intent mode the feature is not known yet, so show no feature line here: the feature question that follows a `split` or `stubs` choice carries that consent instead (Phase 2b).

**Do NOT proceed without an explicit choice.** Nothing is created on GitHub before it, and no context is kept anywhere before it.

- **proceed** (L) → Phase 3, and include the utilization-risk banner in the epic.
- **split-flat** (L) / **stubs-flat** (XL/XXL), or the single `split` / `stubs` of a one-goal split → Phase 2b, filed flat: exactly the issues, labels and links a flat filing files, with no initiative and no parent link. No context is kept anywhere, not even in the run folder.
- **split-initiative** (L) / **stubs-initiative** (XL/XXL) → Phase 2b, which files the initiative before the stubs and keeps its context.
- **full** (XL/XXL) → Phase 3, and include the scope-warning banner in the epic.

## Phase 2b — Emit decomposition stubs (oversized path)

File **one open GitHub issue per functional goal**. A stub is not a third kind of issue: it is an **epic that has been identified but not yet planned**, so it carries the repository's declared epic classification plus exactly one label denoting that unplanned state. Write **no** `backlog.md`; the issue is the stub.

The stub choice at the Phase 2 gate (`split-*` or `stubs-*`) is the consent for this filing; nothing is created before it.

**In intent mode, ask the feature question first.** The stubs choice is the first point this run needs the feature. Ask it now, as "Resolve the feature" describes, then run the feature issue lookup. Its answer, with the option description that says whether a new feature issue is filed, is the consent for the feature issue. Nothing is filed before it. In promotion and discovery mode the feature is already known, and nothing is asked.

1. **Resolve the classification and the unplanned label** (never hard-code either):

    ```bash
    nexus config resolve epic-label
    nexus config resolve epic-type
    nexus config resolve unplanned-label
    ```

2. **Write one transient work-item per stub** into `RUN_DIR` (never committed, never under `<feature-path>`), named `STORY-STUB-<NN>.md`. No `parent:` key on a flat filing. A stub is a sub-issue only of an initiative, and never of an epic: `nexus close` blocks on an epic's open sub-issues, so a stub under an epic would block that epic's close. Only the initiative choice adds the key (see "Under an initiative" below):

    ```markdown
    ---
    ref: "STUB-<NN>"                         # internal authoring key for the blocked_by graph
    title: "<Functional goal as an epic title>"
    blocked_by: [STUB-<NN>, ...] | none      # ordering between goals, this batch only
    labels: [<unplanned-label>]              # the resolved unplanned label — nothing else
    feature_issue: "#<FEATURE_ISSUE>"        # only when the run has a FEATURE_ISSUE ("Resolve the feature"); omit otherwise
    ---

    <one-line functional goal>

    ## Meta

    - **feature:** <feature-path>
    - **feature issue:** #<FEATURE_ISSUE>    <!-- only when the run has a FEATURE_ISSUE; omit the line otherwise -->
    - **estimate:** S | M
    - **candidate stories:** <Story group title>; <Story group title>; …
    - **source:** decomposition of "<original intent>" (<YYYY-MM-DD>)

    ## Decisions this goal hangs on      <!-- discovery mode ONLY — omit this heading entirely otherwise -->

    <one gist per decision — see step 3 below>
    ```

    Each stub must be ≤ M. If the decomposer returns a sub-goal still > M, record `estimate: M` and say so in the goal line; it is re-decomposed when promoted. Write the goal line and every Meta value **unwrapped**, one line each, per "Line breaks" under the epic document structure.

    In **discovery mode** the `feature` value defaults to the one recorded in the discovery doc; ask for a per-stub override only where a goal plainly belongs to a different feature. The `source` line reads `discovery of "<destination>" (<YYYY-MM-DD>)` instead of `decomposition of …`, and it names the destination, **never a path into the discovery folder**, which is removed once the discovery ends.

3. **Copy the decision gists onto each stub (discovery mode only).** Each stub carries the resolved decisions **that goal hangs on**, in **full gist form**: the decision **plus its reasoning**, copied from the ticket files, not the one-line index entry:

    ```markdown
    ### <Ticket title>

    - **Decided:** <the decision>
    - **Why:** <the reasoning, copied from the ticket's resolution>
    - **Refuted alternative:** <the option not taken, and why it lost — omit the line if none>
    ```

    Each gist **names its originating ticket by title only**. Nothing durable may carry a path into the discovery folder, because the folder is removed once the discovery ends and the link would break at exactly the moment a reader needs it. A decision that more than one goal hangs on is copied onto each of them in full; a reference to another stub is not sufficient.

    Hold this text as `GIST_BODY_<NN>`. Step 5 writes **the same text**, unedited, a second time as a comment.

4. **File the feature batch first, when the lookup answered `file-new`** (see "Feature issue lookup" under "Resolve the feature"). It runs before the initiative, when there is one, and before the stubs. Then add the `feature_issue` key and the `feature issue` Meta line to each stub work item from step 2, now that `FEATURE_ISSUE` is known.

    **Then file the batch** through the shared filer, classified as an **epic** rather than a story:

    ```bash
    nexus create-story "${RUN_DIR}" \
        --classification-label "<epic-label>" \
        --classification-type "<epic-type>"
    ```

    The filer upserts every label it will apply **before** creating anything, so a repository that has never seen the unplanned label still files cleanly. If a label can be neither created nor found, the filer reports the gap and creates nothing (grant the token label scope, then re-run). Pass 2 wires the native `blocked_by` edges between the stubs. With `github.project: none` no project is touched. The run is resumable and idempotent: on `⚠️ INCOMPLETE`, re-run the exact same command.

    Discard the transient work-items only after a `✅ Complete` run; step 6 below removes the whole run folder they and everything else in it sit in.

5. **Post the marked gist comment (discovery mode only).** This is the **one** addition the discovery entry mode makes to the emission path above; that path files issues and writes no comments. For each stub, write `GIST_BODY_<NN>` (**the same text already in the body, unedited**) to a file in `RUN_DIR` under the marker, and post it:

    ```markdown
    ## Decisions this goal hangs on

    <GIST_BODY_NN — byte-identical to the copy in the stub body>

    <!-- nexus:discovery-gists -->
    ```

    ```bash
    gh issue comment <stub-issue> --body-file "${RUN_DIR}/gist-<NN>.md"
    ```

    The gist is written twice because the two copies do different jobs. The **body** copy is the one promotion consumes, because promotion seeds its draft from the stub's body. The **comment** copy is the one that **survives**, because promotion rewrites that body wholesale; anything left only in the body is destroyed at exactly the moment the reasoning matters most. The duplication cannot drift, because **neither copy is ever edited again**. The hidden marker is what turns the surviving copy from an archive into an input: `/nxs.decision-record` finds it by that marker when it later designs the promoted epic.

6. **Delete the run folder, now that every stub is filed.** Step 4 finished `✅ Complete` (and, in discovery mode, step 5's gist comments all posted): every issue this run will ever file now exists on GitHub, so the folder that held the working copies has nothing left to hold.

    ```bash
    nexus planning-dir remove --name "nxs-epic-${RUN_NAME}"
    ```

    **Skip this step** on anything short of that: an `⚠️ INCOMPLETE` filing, a feature read-back that did not pass, a discovery-mode gist post that failed, or, for the successors of a stub under an initiative, a successor not yet confirmed as one of the initiative's children. The folder stays exactly as it is, so the same run can be repeated against it — a repeated `nexus create-story` skips what its ledger already shows created and files only the remainder.

### Under an initiative (`split-initiative` / `stubs-initiative` only)

The flat choices skip this section entirely. On the initiative choice the run takes its steps in a fixed order: the context is assembled in the run folder, the initiative is filed first, the context is kept on the initiative issue, the stubs are filed, and the stub numbers and the initiative's own number are written into the initiative last. Each step can be repeated safely.

**First, assemble the context in the run folder**, in `${RUN_DIR}/initiative/context/`. Write only these files, and only text the lead supplied or saw at the gate:

- `context.md`: the gate-shown text, exactly as it was shown, in the lead's words where the lead reworded it: the split table, the objective, the execution order with its reach statements, the split reasoning, the deferred scope and the context summary. Add no heading text, introduction or sentence of your own beyond one heading per part.
- `discovery.md` (discovery mode only): the discovery document, then every resolved ticket under a heading of its title, each copied in full with its decision and its reasoning. The discovery folder is removed once the discovery ends, so no line of this file may point into it. Where a copied line links a file in the discovery folder, name that ticket by its title instead.

- `<PLAN_KEPT_AS>` (when a plan is attached): the plan, byte for byte. Copy the file; never retype or reformat it:

    ```bash
    cp "<plan path>" "${RUN_DIR}/initiative/context/<keptAs>"
    ```

Never write the run's `source.md` or the lead's typed capability description into the context, in any form.

**Before step 4, file the initiative**, as its own one-item batch in its own folder inside `RUN_DIR`. An initiative is a planning container, not an epic: it carries the initiative marker resolved at the gate and nothing else, so neither the epic classification nor the unplanned label. It has no parent.

**Render the body with its context.** Join the context files from the run folder into `${RUN_DIR}/initiative/context.md`, each under a heading that names its source. Write the body text of the template below (everything after its frontmatter, ending with the context summary) to `${RUN_DIR}/initiative/summary.md`, then render:

```bash
nexus initiative-context render --body "${RUN_DIR}/initiative/summary.md" --context "${RUN_DIR}/initiative/context.md" --dir "${RUN_DIR}/initiative/rendered"
```

It prints `{ body, parts, where }`. With `where: "body"` the whole context sits collapsed in the body. With `where: "comments"` the body keeps the summary and a sentence giving the part count, and `part-N.md` files are written beside it. Use `rendered/body.md` as the work item's body.

Write `${RUN_DIR}/initiative/STORY-INITIATIVE.md` as the template's frontmatter followed by the full text of `rendered/body.md`, which already ends with the context. The template shows what `summary.md` holds after its frontmatter. Never file `summary.md` itself, which lacks the hidden record and the collapsed context, and add no second `## Planning context` heading:

```markdown
---
ref: "INITIATIVE"
title: "<the objective, without its closing full stop>"
---

<the objective, exactly as it was accepted at the gate>

## Execution order

1. STUB-<NN> <goal title> — <reach statement, exactly as shown at the gate>
2. STUB-<NN> <goal title> — <reach statement, exactly as shown at the gate>
3. STUB-<NN> <goal title> — <the objective is reached>

## Planning context

<the context summary, exactly as shown at the gate>
```

The body holds the objective, that one ordered list, and the context summary, then the full context that `render` appends (below): no table and no other list of the stubs, because GitHub already shows the initiative's children. Write the objective, each goal title and each reach statement exactly as they were shown at the gate, in the lead's words where the lead reworded them. Add no sentence the lead did not see: nothing on the filed initiative can be edited afterwards. The no-table rule applies outside the collapsed context block, which holds the context text as the lead saw it. `STUB-<NN>` is each stub's own `ref` from step 2, standing in until the stub has an issue number. The list is in the execution order from the gate, which respects every `blocked_by` edge the stubs carry between themselves.

```bash
nexus create-story "${RUN_DIR}/initiative" \
    --classification-label "<initiative-label>" \
    --classification-type "<initiative-type>" \
    --keep-manifest
```

`--keep-manifest` keeps the filer's ledger at `${RUN_DIR}/initiative/.nxs-created.json` after a `✅ Complete` run. That ledger is where the run folder records the initiative's number, and it is why repeating this command never files a second initiative: the ledger already shows the one it filed.

```bash
MANIFEST="${RUN_DIR}/initiative/.nxs-created.json"
INITIATIVE=$(node -p 'JSON.parse(require("node:fs").readFileSync(process.argv[1], "utf8")).initiative.number' "$MANIFEST")
INITIATIVE_URL=$(node -p 'JSON.parse(require("node:fs").readFileSync(process.argv[1], "utf8")).initiative.url' "$MANIFEST")
```

If the filer rejects the body as too long, render again with `--headroom <characters>` larger than before (the default is 8192), which moves the context to comments sooner, and repeat the filing.

If the filing is `⚠️ INCOMPLETE`, or the filer warned that the initiative's issue type was not found, stop and report the run incomplete. File no stub until the initiative exists and carries its marker.

**Then post the context parts, when there are any.** `render` (above) reported how many parts there are. With none, the context is already in the initiative body and there is nothing to post. Otherwise post every part and read it back before any stub is filed. The command reads the initiative's comments before each part and skips a part already there, so a repeat after an interruption posts nothing twice:

```bash
nexus initiative-context post-parts --issue "${INITIATIVE}" --dir "${RUN_DIR}/initiative/rendered"
```

If it exits non-zero, stop and report the run incomplete, naming the part. File no stub until every part is posted and read back. Write nothing to the repository: no folder, nothing for the lead to commit.

**Then name the initiative as each stub's parent.** Add one line to the frontmatter of every `STORY-STUB-<NN>.md` from step 2, with the number just recorded:

```markdown
parent: "#<INITIATIVE>"
```

The link is made by step 4's filer and by nothing else. The filer reads what that parent is filed as before it creates anything, and refuses the whole batch unless it is declared an initiative. Never attach a stub by hand, with `gh` or in the browser: a link made outside the filer skips that check. A refused batch means the initiative does not carry its marker; report that and stop.

**In step 4, add `--keep-manifest`** to the stubs' `nexus create-story` command, so the ledger at `${RUN_DIR}/.nxs-created.json` still maps each stub's `ref` to its issue number once the batch is complete.

**After step 4, write the stub numbers and the initiative's number into the initiative.** The filer rewrites names only within one batch, and the initiative's batch finished before any stub existed, so this is the run's own single edit to the initiative's body. Read the body back from GitHub, name each stub by the `#<issue>` the stubs' ledger records for its `ref` with the command below, which replaces each `STUB-<NN>` outside the collapsed context block, and change nothing inside the collapsed context block or the hidden context record, then write it back:

```bash
gh issue view "${INITIATIVE_URL}" --json body --jq .body > "${RUN_DIR}/initiative/body.md"
nexus initiative-context stub-numbers --body "${RUN_DIR}/initiative/body.md" --ledger "${RUN_DIR}/.nxs-created.json"
gh issue edit "${INITIATIVE_URL}" --body-file "${RUN_DIR}/initiative/body.md"
```

The edit changes nothing else: not the objective, not a goal title, not a reach statement, not the order, not the context summary, not the collapsed context. A body that already names every stub and the initiative by number needs no edit, so repeating this step is safe. If any stub has no number yet (step 4 was `⚠️ INCOMPLETE`), skip the edit, report the run incomplete, and re-run the same commands.

**Then confirm every stub is attached.** A parent link that fails only prints a warning in the filer's output, and the batch still reports `✅ Complete`. So read the initiative's children back and compare them with the set. `<owner>/<repo>` is the repository in `INITIATIVE_URL`:

```bash
gh api "repos/<owner>/<repo>/issues/${INITIATIVE}/sub_issues" --paginate --jq '.[].number'
```

Every stub's number must be in that list. If any stub is missing, the run is **incomplete**: say so, name the missing stubs, and keep the run folder. Then re-run the same step 4 command. The filer skips the issues its ledger already shows created and retries the parent link for each of them, and an existing link counts as success, so nothing is filed twice. Read the children back again afterwards.

**Step 6 runs only after** the initiative is filed, the stubs are filed, every context part is posted and read back, the initiative names every stub by issue number, and every stub is one of its children. Short of that, keep the run folder: it holds both ledgers and the context, and a repeat that cannot read them would file everything a second time.

Then **stop**. Do **not** create a queue entry, a feature `README.md`, or a full epic issue this run. Report in the run-discipline skill's layout:

- **Blocked on me:** promote one stub with `/nxs.epic <issue-number>`. **In discovery mode**, also that `<DISCOVERY>` has been **consumed** and can now be removed, and that removing it is a plain commit the user makes. This command does not delete the folder and **commits nothing**, which is its contract on every path.
- **Changed:** the created issue numbers with their goals. Under an initiative, report the initiative's number first, then the stubs in the initiative's order, then where the context is kept (the initiative body or its numbered comments). Name no folder and ask the lead to commit nothing.
- **Found:** the **cross-feature backlog query**: the whole backlog, this batch included, in one query. Ask for it rather than spelling the label out:

    ```bash
    nexus config backlog-query
    ```

## Phase 3 — Generate the epic

Write one idea per sentence. Put an aside in its own sentence, never between em-dashes. Use no
idiom or coined shorthand. Prefer the common word when it means the same thing. Name the noun when
"it" could point at two things. Say the exact strength you mean: "may", "should" and "must" differ.
Not "closure instantiates the entry, whose subsequent ingestion populates the store" but "close
creates the entry, and distill moves the entry into the concept store". Frontmatter, fenced code,
machine blocks, hashes, label names, shell commands and Given / When / Then lines stay as written.

1. Read `<docs-root>/product/context.md` if present; personas and strategy are canonical there. **Reference** them; do not re-tabulate.
2. Parse the capability description. In promotion mode that is the stub's goal + candidate story titles, and, under an initiative, the initiative's body and kept context, bounded by the stub's own goal (Phase 0): build on the decisions they already made rather than re-deriving them, and put work they assign to a sibling stub under Out of Scope, naming that stub. In discovery mode it is the discovery doc's destination plus the resolved decisions in full; the epic is built **on top of** those decisions, not by re-deriving them.
    - Extract actors, goals, actions, data, constraints, business value.
    - Decompose into **3–8 user stories**, each independently deliverable (INVEST).
    - **Size each story `S` or `M`** (story-scale rubric) and **split any story that would exceed M** into ≤ M stories before finalizing. The story is the implementation unit, so an oversized story is split here, not filed. Record each story's `size`.
    - **Order the stories while you draft them** (nxs-razor §10). Write the epic's `## Implementation Order` block: one row per story, naming the stories it waits on by title, or `none`. Ordering is not assigned after approval: the gate shows the reviewer what each story waits on, and the closure check needs the graph before anything is filed. Generate both the rows and the necessity line below from the story headings; never re-type a title.
    - **Answer the necessity question** (nxs-razor §7): which of these stories does the smallest usable version of this capability need? Write the answer as the epic's `## Smallest Usable Version` line. It is scope reasoning a later reader consumes, so it is one of the few razor outputs that reaches the filed body. It is also **checked, not asserted** (nxs-razor §11): the set you name must be closed under the ordering block's blockers, so name a story's blockers alongside it or leave that story out.
    - For unclear aspects, make informed guesses from context and standards. Mark `[NEEDS CLARIFICATION: …]` only when the choice materially changes scope or UX and no reasonable default exists. **Max 3 markers.** Prioritize: scope > security/privacy > UX > technical.
3. For each story assign **`story_type`**:
    - `user`: acceptance criteria describe a behavioral outcome observable by an end-user.
    - `system`: acceptance criteria are a measurable technical assertion (metric, threshold, or pass/fail contract). Prose-only ACs ("implement caching") are not acceptable for a `system` story.
4. **Roll up the epic complexity.** Derive `complexity` from the sized stories (dominant story size + story count + cross-story integration) and set `complexity_drivers` to match. **If the rollup exceeds M**, stop and return to the Phase 2 gate (present the L/XL/XXL options; stubs are the expected path) before writing anything.
5. Write the epic document (structure below). Resolve any remaining clarifications with the user before finalizing (use the clarification format in the guidelines).

## Phase 4 — Write the draft to the run folder (commit nothing)

The epic is drafted **only into `RUN_DIR`** (established in Phase 1), never to `.nexus/queue/` and never under `docs/`. Nothing is committed at planning; the committed queue entry is created at close.

```bash
DRAFT_DIR="$RUN_DIR"
```

`DRAFT_DIR` is `RUN_DIR` itself, not a folder nested inside it: the whole run — the draft, its source text, its derived filing body and (on the decomposition path) its stub work items — sits beside itself in one place a reviewer can open.

**Store the assets intake result beside the draft** (when `--assets` was passed): write the JSON the intake step printed (with its `assets` list) verbatim to `${DRAFT_DIR}/assets.json`. A resumed run (Phase 0 step 1) recovers `ASSETS` from it after a `revise`. It stays inside `RUN_DIR` like the draft: it is never copied into `epic.filing.md` and never reaches an issue. **Do not put the declared paths in the draft's frontmatter**: the frontmatter is embedded onto the epic issue as its meta block, and the Phase 6 assertion scans every line of the filing body, frontmatter included.

**Materialize the run's source text first.** Write, verbatim, into `${DRAFT_DIR}/source.md`: the capability description the lead typed (intent mode), the stub issue's body (promotion mode), or the discovery document plus every resolved ticket (discovery mode). When a plan is attached, write that text first, then the attached plan, verbatim, under a heading naming its file, so an item drawn from the plan can be cited as asked.

**In promotion mode under an initiative** (Phase 0's lookup found `context` or `body-only`), `source.md` is the stub body under the heading `## From stub #<n>: its issue body`, then the initiative's body and its planning context, each under a heading naming its origin, exactly as the lookup writes them. Write the stub body alone to `${DRAFT_DIR}/stub-source.md` too, for the reading list below:

```bash
nexus initiative-context lookup --issue <n> --out "${DRAFT_DIR}/initiative-context.md"
```

Append that file to `source.md` after the stub body. It stays inside `RUN_DIR` like the rest of the source text. Write it before labelling anything, because the labels cite it, and the gate has no other way to see what the lead actually asked for. It stays inside `RUN_DIR`: no part of it is posted to an issue, a comment or a report — the only things that ever leave `RUN_DIR` are the derived `epic.filing.md` (Phase 6) and the transient story/stub work-items filed from it, and every one of those is asserted clean of drafting-time content before it is used (Phase 6, `--assert-clean`).

**Then label every story heading, every acceptance criterion, every assumption and every out-of-scope item** inline, `[asked: "…"]` with a fragment quoted from `source.md`, or `[inferred]`. The vocabulary is the skill's and has two values. **Label every story heading**: a story's own label decides whether the approval gate files it by default, so it is a claim the reviewer has to see and be able to reject, not a rendering hint.

**Refer to each asset by its local path, exactly as declared** (when `ASSETS` is set). Put the reference in the section it illustrates: a story's `### Story` section for that story's diagram, an epic-level section for an epic-level one. Write it as a Markdown image or link whose target is the declared path: `![the filing flow](assets/flow.png)`, `[the mockup](assets/mock.html)`. Write the path verbatim; the Phase 6 attach step matches it exactly. **Nothing is created while drafting.** The reviewer approves a draft that names files on the lead's machine, so a revise at the gate costs nothing. A declared asset the draft never mentions is not attached either. It is reported at filing and skipped.

`EPIC_SLUG` is the epic's kebab-case slug decided in Phase 3 (the same value written to the draft's `slug:` frontmatter). Write the epic to `${DRAFT_DIR}/epic.md`. This is the working draft the epic gate (Phase 4b) and the approval digest (Phase 5) read, and the source the filing skill (Phase 6) files from. It is transient: it is **not** committed, and after filing it can be discarded.

**In intent mode, leave `feature`, `feature_path` and `feature_issue` out of the draft's frontmatter.** The feature is not known yet. They are written after the feature question is answered at Phase 5, before the filing body is derived.

Write it **unwrapped**: one line per paragraph, per bullet, per table row. This draft is filed verbatim as the issue body, so a hard wrap here is a hard wrap the reader sees. See "Line breaks" under the epic document structure.

**Propose the reading list** (every entry mode, including a promoted backlog stub whenever it was filed). After the draft is written and before the epic gate, run the deterministic list builder. No model picks the pages.

```bash
nexus reading-list --draft "${DRAFT_DIR}/epic.md" --input "${DRAFT_DIR}/source.md"
```

**In promotion mode under an initiative, pass `--input "${DRAFT_DIR}/stub-source.md"` instead.** The reading list is built from the stub body and the draft, never from the initiative's context: the list is capped at seven pages, and a context covering the whole initiative would crowd out the pages this stub needs.

It matches the source text, the draft's title and its Description against every active concept page's title and aliases as whole phrases, adds the pages those matches name one step away and no further, caps the list at seven (direct matches first, then neighbours named by more matches) and writes the list into the draft's `concepts:` field. It also saves the offered pages, with the ones beyond the cap, beside the draft for the digest. Archived and deprecated pages are never proposed. A resumed draft that already carries a list keeps it, hand edits included. An empty store or no match leaves `concepts: []`; that is not an error. Never write page text onto the draft or any issue: the field holds page names only.

**Invariant:** after this command completes, the working tree shows **zero** new files under `.nexus/queue/` (Success Metric 1). Never `mkdir .nexus/queue/…`: the queue entry is created at close.

The feature nav index (`<feature-path>/README.md`) is **not** written here. It is written in Phase 6, after the epic issue exists, so its `## Epics` entry links directly to the issue.

## Phase 4b — Epic gate (nxs-epic-gate)

Before showing the approval digest, run the **`nxs-epic-gate`** agent against the just-written `${DRAFT_DIR}/epic.md` draft. It is the planning-consistency check the story issues are filed behind. It verifies acceptance-criteria quality by `story_type`, story well-formedness (S/M sizing, INVEST), and epic internal consistency (no unresolved `[NEEDS CLARIFICATION]`, no self-contradicting terms). It checks the epic alone; story↔design coverage needs the decision record and is `/nxs.decision-record`'s job, not this gate's.

```
Invoke: nxs-epic-gate
Input: ${DRAFT_DIR}/epic.md
Source text: ${DRAFT_DIR}/source.md
```

The gate runs the razor's checker (`nexus razor-check`) against that pair. It reports; it edits
nothing and creates nothing. **A blocking razor finding is a high finding: do not render the Phase 5
digest.** Fix `${DRAFT_DIR}/epic.md` (cut the item, restate the citation, add the story's stated
reason, or repair the ordering block or the necessity line) and re-run the gate until it is clean. A
draft that breaks a counted limit, or that names a smallest usable version which cannot run,
**never reaches the reviewer**.

The closure finding (nxs-razor §11) is the one to read carefully. It names the draft, the story in the smallest usable version, and the excluded story that story waits on. Either pull the blocker into the `## Smallest Usable Version` line or drop the story that needs it. The answer is scope reasoning, so it is yours and the lead's, not the checker's.

The gate's **mechanism observations** are the one razor finding that does not block. Carry each into the Phase 5 digest verbatim, as an observation beside the story it belongs to, and let the reviewer decide.

Fold the findings into Phase 5:

- **No critical/high findings** → carry the gate result into the digest as a one-line "epic gate: clean" and continue.
- **Critical or high findings** → do **not** render the approval prompt. Surface the findings, fix `epic.md` in place (or resolve with the user where judgment is needed), then re-run the gate until it is clean. The gate is read-only; you apply the fixes.
- **Exception: unresolved `[NEEDS CLARIFICATION]` markers.** Do **not** treat these as a blocking gate finding to auto-fix here. Their disposition belongs to the user at the **Phase 5 open-questions gate** (`answer` vs. `proceed` with them embedded), not to this gate. Carry any such finding forward as context for that gate and continue. The gate's other checks (AC quality, sizing/INVEST, self-contradiction) still block as normal.

## Phase 5 — Approval digest (MANDATORY STOP)

Present a **decision-grade digest** for approval: the read-surface, not the full file. The full `epic.md` stays at `${DRAFT_DIR}/epic.md` as drill-down — **report that path** immediately above the digest, so the reviewer can open the full stories in the checkout before deciding rather than trusting the condensation. This is the human checkpoint. A reviewer approves the epic *and* its story breakdown here, in one screen, instead of glossing a long document.

**Open questions gate (MANDATORY STOP).** If `## Open Questions` carries any `[NEEDS CLARIFICATION]` items, issue creation is **blocked**. Present each item using the clarification format (Guidelines), then ask via **`AskUserQuestion`** (per the interaction convention) how to unblock:

| Option | Action |
|--------|--------|
| **answer** (recommended) | Resolve the questions now: apply the answers to `epic.md`, remove the `[NEEDS CLARIFICATION]` markers, then continue with `## Open Questions` empty. |
| **proceed** | File the issues anyway **with the open questions embedded**: the `[NEEDS CLARIFICATION]` items stay in `epic.md`'s `## Open Questions` and are carried verbatim into the epic issue body as an explicit unresolved-caveats section. |

Only one of these two selections unblocks the gate. **Do NOT render the approval prompt or create any issue while a `[NEEDS CLARIFICATION]` marker remains AND the user has not explicitly chosen `proceed`.**

- **answer** → apply the answers, remove every marker (loop until `## Open Questions` is empty), then render the digest below.
- **proceed** → keep the markers in place and render the digest below, with the `## Open Questions` items surfaced in the digest (see the digest template) so the reviewer approves the epic *knowing* it ships with unresolved questions.

Then render the digest:

```markdown
# Feature: <Feature Name>   <!-- intent mode: the feature the run proposes, marked "(proposed)"; the lead answers it in the question below -->

<the one-line capability statement recorded when the feature was resolved (the README is not written yet)>

<when the feature issue lookup printed a non-empty `line`, that line, verbatim>

# Proposal

## <Epic Title>   ·   complexity: <S|M|L|XL>

<when ASSETS is set — the assets line, informed consent to attach them:>
**Assets:** <n> file(s) → issue artifacts on the issue whose body names each, visible to everyone who can read that issue — <file names, comma-separated>

<everything in epic.md between the H1 title and `## User Stories` — Description, Success Metrics,
Personas — verbatim (condense only obvious redundancy).>

<if the user chose **proceed** at the open-questions gate, render the remaining `[NEEDS
CLARIFICATION]` items here under a `### ⚠️ Unresolved questions (shipping anyway)` callout, so the
approval is made with them in view. If they chose **answer**, `## Open Questions` is empty and this
is omitted.>
```

**The stories and the boundaries are not rendered here.** They are the checklist below, which is the
one place the reviewer reads them — a digest that lists the stories and then a second list that says
which of them get filed makes the reviewer hold two sets in their head and diff them, and what they
approve is then a set they reconstructed rather than one they read.

**Then render the checklist** (nxs-razor §8), directly under the digest and before the choice. It is
the filed set, written out and already ticked: **a ticked line is what a plain approval files**, an
unticked one is offered, and a number flips the line it names. The default is **addition** — the
smallest usable version and nothing else — so scope the lead never asked for takes an act of will to
acquire rather than an act of vigilance to avoid.

**Take the lines, their ticks and their numbering from the checker, not by hand:**

```bash
nexus razor-offer --draft "${DRAFT_DIR}/epic.md"
```

It prints one numbered list: every story — the smallest usable version first and ticked, then the
stories it excludes, asked-for before model-added, each band in the order the `## Implementation
Order` block unlocks it — then every model-added acceptance criterion on a story the default files,
grouped under it, then every assumption and every out-of-scope item. Each line carries its tick, its
number, its blockers and its provenance. **Transcribe it; derive nothing.**

**Render it inside a fenced code block** (nxs-razor §8), under this heading, with the checker's
lines pasted between the fences byte for byte — its group headings, its indentation, its ticks and
its numbers. Do **not** render the checklist as live markdown: the reviewer's client renders
what you emit, a `- [x]` line is consumed as a task-list control and the numbers are re-sequenced
from the list's own position, and what reaches the screen is then an unnumbered, untickable list
naming nothing the reviewer can flip. The fence is what makes the ticks and the numbers survive.

````markdown
### The filed set — untick to drop, tick to add

```
<every line of `nexus razor-offer` below its first, verbatim — for example:>

Stories
  [x]  1. <Story Title> · <size> · waits on: none · you asked: "<the story's asked fragment, verbatim>"
  [ ]  2. <Story Title> · <size> · waits on: <Story Title> · you asked: "<fragment>"
  [ ]  3. <Story Title> · <size> · waits on: <Story Title> · inferred

Acceptance criteria — model-added, on stories above
  <Story Title>
  [x]  4. <the criterion, verbatim minus its label> · inferred

Assumptions
  [x]  5. <the assumption, verbatim minus its label> · inferred

Out of scope
  [x]  6. <the out-of-scope item, verbatim minus its label> · you asked: "<fragment>"
```

Type the numbers you want to flip, or nothing to take it as ticked.
````

**The reading list is the last group of the same checklist.** `nexus razor-offer` appends it, numbered on from the boundaries: each proposed page ticked with the reason it was proposed (the phrase it matched, or the page it neighbours) and each page that qualified beyond the cap unticked. Transcribe it with the rest. The cap of seven holds for the reviewer: a selection that leaves more than seven pages ticked is refused, and the reviewer returns to the choice. Adding a page that was not offered takes a revise, by editing `concepts:` in the draft.

**Every line is numbered and every number flips exactly one line**, in whichever direction that line
is currently set. There is no group whose numbers mean something different from another group's, and
no unnumbered group the reviewer has to read differently. One typed selection carries the whole
decision.

**Keep the ticks in the text.** Do **not** render this as `AskUserQuestion` checkboxes — that
control cannot arrive pre-ticked, so an untouched box would mean *drop it* and the default would be
unrenderable (nxs-razor §8, the shared shape). The question below carries only the three actions.

**What a tick governs, and why each kind is listed the way it is, is nxs-razor §8.** It decides which
lines the checker emits, so the list above already embodies it; read §8 rather than re-deriving it
here.

If the gate reported a mechanism observation, show it beside its story here. It is not a tick and not
a flip; it is a thing to look at.

Then ask for the decision via **`AskUserQuestion`** (per the interaction convention). Do not emit a
free-text prompt line. Because mid-turn markdown is not guaranteed to reach the reviewer's screen,
**carry the ticked set into the question itself** — name the ticked stories and the counts in the
question text, so the choice is readable from the dialog alone. Three options, each shown as its
label and its effect:

- "**approve** — file it as ticked." Files the smallest usable version, every model-added criterion
  on it, and every boundary. Adds no story.
- "**approve with changes** — the same, after flipping the numbers the reviewer names."
- "**revise** — stop." Edit the `${DRAFT_DIR}/epic.md` draft, then re-run with `/nxs.epic --resume`.

**The feature question (intent mode) is asked in the same `AskUserQuestion` call**, as its second question, built as "Resolve the feature" step 4 describes. One stop carries both answers, so the lead is never stopped earlier just to name the feature. In promotion and discovery mode the feature is already known: ask no second question. On a `revise`, discard the feature answer; the resumed run asks again. On either approve, write `feature` and `feature_path` into `${DRAFT_DIR}/epic.md`'s frontmatter and run the feature issue lookup, before the approved set is applied. If the lookup stops the run, file nothing and report its `line`.

**Do NOT create any issue without an explicit approval** (an `AskUserQuestion` selection of one of the two approve options, or an "Other" answer that clearly means approve). The assets line is part of what is approved.

- `approve` → apply the step below with the filed set equal to the ticked set.
- `approve with changes` → take the numbers (typed as a list, e.g. `2, 4`), flip those lines, apply the step below, then Phase 6. **An empty selection is identical to a plain approval**: the ticked set, no re-render and no second confirmation.
- `revise` → stop. Leave `RUN_DIR` intact for editing; **report `${DRAFT_DIR}/epic.md`'s path again** as the file to edit and the one `/nxs.epic --resume` reads. Nothing is committed, so there is nothing to clean up, and **no artifact exists**: assets are attached only in Phase 6, after the issues are filed. Leave `${DRAFT_DIR}/assets.json` beside the draft: the resumed run recovers the declared assets from it, so the attach step runs on the resumed filing too.

**Scope the reviewer does not take is treated by where it came from.** A model-added story left unticked is discarded and leaves no trace anywhere: no issue, no note, no later triage. An **asked-for** story left unticked is **deferred, not dropped**: Phase 6 step 8 files it as one epic stub the lead can plan later under this same gate, so deferring costs them nothing and forgets nothing. This holds for a story the reviewer unticked out of the smallest usable version as much as for one that arrived unticked — the treatment follows the story's provenance, never how it came to be unticked.

### Applying the approved set (before any issue is created)

The **filed set** is the ticked set after the reviewer's flips are applied: the smallest usable version, minus any story they unticked, plus any story they ticked. Everything here is an edit to `${DRAFT_DIR}/epic.md`, made **before** Phase 6 derives the filing body. Nothing is added or removed after something is filed.

0. **Write the approved reading list.** Take the ticked pages of the reading-list group after the reviewer's flips and run `nexus reading-list --draft "${DRAFT_DIR}/epic.md" --apply <page,page,…>` (an empty set is `--apply ""`). It refuses a page that was not offered and any set over seven; report the refusal and return to the choice, filing nothing. The list is written into the draft's frontmatter before the filing body is derived, and the existing metadata block carries it onto the issue unchanged. A plain approval applies the list exactly as ticked.
1. **Refuse a selection naming already-filed content.** If a prior partial run filed the epic or a story (the draft's frontmatter carries `link`, or a story carries an issue number), a number naming it is **refused with the reason stated**, never silently applied. Report which numbers were refused and what remains.
2. **Refuse an empty filed set.** At least one story is always filed; a selection that would file none is a revise, not an approval. Say so and return to the choice.
3. **Re-check closure over the filed set.** The rule reads: "Re-check closure over the filed set — before any edit, over the graph as drafted."

    ```bash
    nexus razor-check --draft "${DRAFT_DIR}/epic.md" --filed "<Story Title>; <Story Title>; …"
    ```

    This is the apply-time arm of nxs-razor §11, and **its position is the whole of it**. It reads the `## Implementation Order` block as the drafter wrote it, so an addition whose blocker the reviewer did not also take is a story waiting on a story outside the filed set, and the check blocks. If the graph were edited first (a dropped story's row deleted, or its dependents re-parented onto its own blockers), every filed set would be closed by construction: the edge the rule exists to catch is the edge that was rewritten, and the arm could never fire in the direction the addition convention added it for.

    A non-zero exit **returns to the choice** with the pair it named. The reviewer either takes the blocker too or drops the addition; **nothing is re-parented on their behalf**, because "exactly the named items join the filed set" and a set silently re-wired to run is a set they did not approve. Nothing has been edited at this point, so there is nothing to undo.

4. **Apply the selection.** Delete the `### Story` section of every story outside the filed set, and delete the lines of every criterion and every boundary the reviewer unticked. Delete each dropped story's row from the `## Implementation Order` block too, so the block describes the filed set. **Re-derive the `## Smallest Usable Version` line from the filed story set** — it reaches the filed issue, so a line still naming a story nobody filed asserts a necessity the epic does not have. No surviving story waits on a deleted one, because step 3 refused the set otherwise, so **no cascade follows and no edge is re-parented**.
5. **Re-derive what the story set determined: one step, in one place.** Run it whenever the filed story set **differs from the drafted one, in either direction**: an addition and a removal both change the set, and all three of these are properties of the set rather than of one direction of travel. Skip it only when the two sets are identical.

    - the epic `complexity` rollup, re-derived **from the filed story set** by the Phase 3 step-4 rule, never from the draft as it was first written. **Step 6's `--filed` run checks this one mechanically**: the rollup may not sit below the largest size in the filed set, and it may not sit above it with `complexity_drivers` stating nothing that raises it. How far cross-story integration raises it is still the judgment. The check is that the judgment was made over the stories actually filed, and is stated;
    - the **needs-design** label that follows from that new value in Phase 6. A change that drops the epic below the threshold must drop the label, and **additions that carry the epic past it must gain the label**. Otherwise the epic filed demands a record it does not warrant, or omits one it does. The label is not re-derived by hand either: it follows from the checked rollup by the one threshold Phase 6 step 1 states, and the `--filed` report names the warrant it implies;
    - any utilization-risk or scope banner in the epic body quoting the pre-change assessment, **re-derived, or removed**, so any warning the epic still carries **describes the story set that was actually filed**. A stale banner asserts a sizing the epic no longer has, to every future reader of the issue.

6. **Re-run the checker and the gate on the edited draft**, then continue to Phase 6:

    ```bash
    nexus razor-check --draft "${DRAFT_DIR}/epic.md" --filed "<the same filed titles>"
    ```

    The same command, now over the edited draft. It checks closure again, which is cheap and catches an edit that went wrong. It also runs the arm that reads the re-derived rollup, so a `complexity` or a `complexity_drivers` step 5 left describing stories nobody filed blocks here rather than reaching an issue. Then **re-run the gate** (Phase 4b). A set the reviewer assembled at the gate has been checked by nothing until both have run.

## Phase 6 — File the epic and story issues (on approve)

**File the feature batch before anything else, when the lookup answered `file-new`** (see "Feature issue lookup" under "Resolve the feature"), and write `feature_issue` into `${DRAFT_DIR}/epic.md`'s frontmatter, so the derived body below carries it. A repeat reuses the issue the batch's ledger records.

**Derive the filing body first (before step 1).** The draft carries provenance labels and the drafting-time ordering block; the issues must not. **The checker derives it and asserts it in one step.** Hand-stripping a label out of a dozen headings is exactly the clerical pass a model drops one line of:

```bash
nexus razor-check --draft "${DRAFT_DIR}/epic.md" --derive "${DRAFT_DIR}/epic.filing.md"
```

It writes `epic.filing.md` with every `[asked: "…"]` and `[inferred]` label removed and the whole `## Implementation Order` section removed. **It also numbers each story's acceptance criteria** `AC1`, `AC2`, … in list order, writing the ID at the start of the criterion's text after the checkbox as `AC<k>:`. The numbering happens here, after the lead's cuts, so the digest and the labelled draft `epic.md` carry no criterion ID and a cut leaves no gap; deriving again from the same approved draft gives the same IDs. The ID carries no story number: outside its story a criterion is cited with the story's issue number in front, such as `1169:AC2`. **The ordering block dies here**, because the native dependency edges wired in step 4 own the graph once the issues exist. It then asserts that no drafting-time token survived into what it wrote.

A non-zero exit stops the run: **file nothing**, fix the draft, and re-derive. The assertion covers a surviving template placeholder (`{{…}}`) and observation marker (`⚠️ razor:`) as well as a label, so nothing drafting-time reaches an issue. (`--assert-clean` runs the same assertion over a body derived some other way, and every other stage's filing body still goes through it.)

**Assets stay as local paths until the issues exist (when `ASSETS` is set).** An issue artifact can only be created on a filed issue, so the derived body keeps each asset's declared path. The epic and story issues are filed with those paths, and step 4b attaches the assets and replaces each path with its artifact's address. Do **not** pass `--asset-path` to any `--assert-clean` before filing: the paths are expected there until step 4b.

**Every command below names `epic.filing.md` explicitly.** The two files have different jobs, and a blanket sentence cannot carry the distinction through a dozen concrete commands:

| File | Role |
|---|---|
| `${DRAFT_DIR}/epic.md` | the labelled draft: the reviewer's drill-down, and the run's **record of what was filed** (its frontmatter carries `link`) |
| `${DRAFT_DIR}/epic.filing.md` | the derived clean body: **everything filed is filed from here**, and it is re-derived from `epic.md` on every run |

Because the derived file is rebuilt each run, the epic issue number is recorded on the labelled `epic.md`, not on the derived file. Step 1 says how.

Issue creation is **coupled**: the epic issue and its story sub-issues are created together in this one step. There is no separate task command. The story is the implementation unit, so each story becomes one GitHub issue, child of the epic issue.

1. **Create (or reuse) the epic issue (idempotent).** If `${DRAFT_DIR}/epic.md`'s frontmatter already carries `link`, the epic issue was filed in a prior run of this command: **reuse that number; do not create a second epic issue** (Success Metric / AC: a re-run reuses the recorded number). Otherwise:

    ```bash
    # intent mode — create a new epic issue
    nexus create-epic "${DRAFT_DIR}/epic.filing.md"

    # promotion mode — populate the stub's OWN issue in place
    nexus create-epic "${DRAFT_DIR}/epic.filing.md" \
        --promote <PROMOTE>
    ```

    **In promotion mode nothing is created and nothing is closed.** The epic body, the `nexus:epic-meta` block and the epic classification land on the issue the stub was filed under, and the unplanned label comes off. So the number the scope was deferred under is the number it ships and closes under, and every dependency edge and body mention written back then stays valid. The filer re-checks legality itself: a target that no longer carries the unplanned label is refused with nothing written.

    The skill reads `epic` (title) and `type` from frontmatter, **embeds the raw planning frontmatter onto the issue as a hidden `nexus:epic-meta` block** (so the resolver can rebuild the full `epic.md` field shape from the issue number alone), creates the issue, and writes `link: "#<n>"` back into the file it was given, here `epic.filing.md`. **When the epic was filed into a repository other than this checkout, it also writes `issues_repo: "<owner>/<repo>"` beside it**, so the draft's otherwise-bare issue references (`link`, and every `#N` a later run copies from it) have a declared home the moment they leave this file (`nxs-issue-reference` skill). Set `EPIC` = that number.

    **Then copy that `link: "#<n>"` line, and the `issues_repo:` line when present, into `${DRAFT_DIR}/epic.md`'s frontmatter.** The derived file is rebuilt from `epic.md` on every run, so a number recorded only on it is lost the moment the run is repeated, and the next run files a second epic issue. Recording it on the labelled draft is what makes the idempotency check at the top of this step true.

    It also applies the **needs-design** label from the epic's `complexity` rollup: **M or larger** carries it, **S** does not, and an absent rollup errs toward carrying it. That label is the declarative gate. `/nxs.decision-record` files the decision record as a sub-issue for a labelled epic, and the downstream gates decide "should this epic have a record?" from the issue graph alone, so an epic filed by hand outside Nexus (no label, no record) is treated as an epic without a record rather than an error. The threshold is a stated default: **edit the label on the issue** to override it either way; nothing here is remembered off the issue.

2. **Sequence the stories: derive the sequence from the draft's `## Implementation Order` block.** The ordering was settled in Phase 3 and shown to the reviewer at the digest; deriving it again here from scratch would file an ordering nobody approved. Walk the block so a story follows everything it waits on, assign each a ref `STORY-<EPIC>.<SEQ>` (`SEQ` zero-padded, in that order), and translate each row's blocker titles into that story's `blocked_by` refs, `none` where the row says `none`. Do **not** split or merge; sizing happened in Phase 3.

   The ref is an **authoring key with the lifetime of this batch**, not a name for the story. It exists only so a story can name a sibling before `gh issue create` has created any issue numbers. It never survives filing on an issue, is never reported after filing, and is never re-derived downstream.

   Use it wherever a story must name a sibling, in `blocked_by` **and in body prose** (`extends STORY-<EPIC>.<SEQ>`). Step 4's pass 3 rewrites every prose ref to `#<issue>` once the numbers exist, so the ref never reaches a reader. Never hand-write a `#<n>` for a story in this batch: the number is not knowable at authoring time, and a guess points at an unrelated issue.

3. **Write transient story work-items** into `RUN_DIR`, one `STORY-<EPIC>.<SEQ>.md` per story, with the frontmatter the creation skill consumes and the story body as the issue body.

   Each body is a **verbatim transcription** of that story's section in the derived `${DRAFT_DIR}/epic.filing.md`. Copy the prose across; do not re-draft it. Transcribing from the labelled `epic.md` would carry a provenance label onto a story issue, which is the one leak the derived body exists to prevent. The epic was approved at the Phase 5 digest on that wording, so a sentence rewritten here would reach the issue unapproved. Only the attach step 4b and the ref rewrite in step 4's pass 3 (`STORY-<EPIC>.<SEQ>` → `#<issue>`) may change a body after approval:

    ```markdown
    ---
    ref: "STORY-<EPIC>.<SEQ>"          # internal authoring key — NOT shown on the issue
    title: "<Story Title>"             # clean title; no STORY-<EPIC>.<SEQ> prefix
    blocked_by: [STORY-<EPIC>.<SEQ>, ...] | none   # blocker refs (this batch)
    labels: [<label>, ...]      # from .nexus/config/issue-labels.yaml — applicable only
    parent: "#<EPIC>"
    project: "<org/repo from .nexus/config/config.* if present>"
    ---

    **As a** … **I want** … **so that** …

    ## Acceptance Criteria
    - [ ] …

    ## Notes
    …
    ```

    The body is the issue body verbatim. Write it **unwrapped** (one line per paragraph, per AC bullet, per note), per "Line breaks" under the epic document structure.

    The `ref` is the stable planning-time key (the GitHub issue numbers don't exist yet, so the `blocked_by` graph is authored against refs). It stays internal: the issue **title is clean**, and the skill resolves refs → issue numbers itself. Read valid labels from `.nexus/config/issue-labels.yaml`; select only applicable ones per story.

    **Then assert every work-item, before step 4 files any of them:**

    ```bash
    nexus razor-check --draft "${DRAFT_DIR}/epic.filing.md" --assert-criterion-ids || exit 1
    for item in "${RUN_DIR}"/STORY-*.md; do
        nexus razor-check --draft "$item" --assert-clean || exit 1
        nexus razor-check --draft "$item" --assert-criterion-ids || exit 1
    done
    ```

    `--assert-criterion-ids` refuses a body whose story has a criterion without an `AC<k>` ID or two criteria sharing one, naming each line. Run it before any issue is created: the story issues are filed with their IDs already in place, and no stage changes a filed story's text afterwards to add one.

    A non-zero exit stops the run: **file nothing**, fix the work-item, and re-assert. The epic body was asserted at the top of this phase and each story body is transcribed out of it. But a transcription is a copy made by hand, and for a six-story epic six of the seven bodies that reach GitHub are copies. Clean-by-copying is the remembered-not-checked mode the derived body exists to end, so the copies are checked on the same terms as the original.

4. **Create the story issues:**

    ```bash
    nexus create-story "${RUN_DIR}"
    ```

    The skill runs three passes. Pass 1 creates each issue (clean title), links it as a sub-issue of `#<EPIC>`, and adds it to the project, recording each `ref → issue` mapping. Pass 2 wires the **native GitHub `blocked_by` dependencies** from each story's `blocked_by` refs. Pass 3 rewrites every `STORY-<EPIC>.<SEQ>` left in a story **body**, and in the epic issue's own body, to the `#<issue>` it now resolves to, so no ref survives filing as dead text. An initiative's collapsed planning context is left as filed: refs inside it are neither rewritten nor checked, because its text is digest-checked. A prose ref outside it naming a story outside this batch fails the run closed; fix it in the source `STORY-*.md` and re-run.

    The skill is **resumable and idempotent**: it retries transient GitHub failures, records progress to a `.nxs-created.json` ledger in the folder, and ends with a SUMMARY. **If it prints `⚠️ INCOMPLETE`** (non-zero exit), do **not** hand-create the missing issues; re-run the exact same command. Already-created issues are skipped via the ledger (no duplicates) and only the remainder is filed. Discard the transient files only **after** a `✅ Complete` run. The stories live in `epic.md`; the issues are then the working surface.

4b. **Attach the assets (when `ASSETS` is set).** Run once for the epic issue and once for each story issue `nexus create-story` filed, passing every declared path each time; `<repo>` is the repository that issue was filed into (`nexus config resolve epic-repo` or `story-repo`; omit `--repo` when it resolves to nothing):

    ```bash
    nexus assets attach --issue <n> --asset <path> [--asset <path> ...] [--repo <repo>]
    ```

    It reads the issue's live body, creates one artifact per asset that body names, and edits the body once so each local path becomes the artifact's address. An asset no body names comes back `unreferenced` from every call; report it in Phase 7. **A non-zero exit stops the run before step 6** and names the issue; the body was left as filed. Re-run the same command once the cause is fixed: artifacts already created are reused, never duplicated. Keep `RUN_DIR` until every call has succeeded.

5. **Do not persist the sequence to a committed file.** The authoritative dependency graph lives on the GitHub issues themselves (the native `blocked_by` edges wired in step 4). The resolver rebuilds the `## Implementation Sequence` table from those live edges on demand, so there is **no** queue `epic.md` to append it to and no separate index file. Keep the ordered sequence you computed in step 2 in memory only, and surface it in the Phase 7 completion report:

    ```markdown
    | Issue | blocked_by |
    |---|---|
    | #<n> | none |
    | #<m> | #<n> |
    ```

    Report the sequence by **issue number**; the `STORY-<EPIC>.<SEQ>` refs died at step 4. They exist only to wire `blocked_by` inside a batch that has no issue numbers yet. Once the issues are filed a story has exactly one name, and the ref is positional, so keeping it would hand every story a second name that silently shifts whenever the epic is re-scoped.

**When the listing answered anything but `"off"`, skip steps 6 and 7: an opted-in repository writes no feature folder, no feature README and no features index row, in intent, promotion, discovery and stub runs alike, and leaves an existing README and the index unchanged.** Filing then leaves the working tree unchanged.

6. **Write the feature nav index.** Now that the issue exists, write `<feature-path>/README.md` with an `## Epics` entry that links **directly to the epic issue `#<EPIC>`**: no draft, no later update. The entry must be a clickable **markdown link** to the issue, not a bare `#<EPIC>` ref (a bare ref does not resolve in a repo `.md` file). Resolve the issue URL from the `gh` CLI: `gh issue view <EPIC> $REPO_ARG --json url -q .url`, where `$REPO_ARG` is `-R <repo>` for the `nexus config resolve epic-repo` value this epic was filed into (empty when that resolves to nothing). Only if that call itself fails, fall back to `gh repo view $REPO_ARG --json url -q .url` + `/issues/<EPIC>` with the same `$REPO_ARG`. Never use a bare `gh repo view`: it answers for the current repo and builds a URL into the wrong repository whenever the epic was filed elsewhere.
   If the README does not exist (new feature), create it from the skeleton below using the name + one-line statement recorded when the feature was resolved. If it exists (a multi-epic feature), append the new entry to `## Epics`. The capability statement is a durable read surface and carries the same style as the epic body (see *Prose convention*).

    ```markdown
    ---
    feature: "<Feature Name>"
    ---

    # <Feature Name>

    <one-line capability statement>

    ## Epics

    - **<Epic Title>** — [#<EPIC>](<epic-issue-url>)
    ```

    Give it **no backlog section**. The feature a stub belongs to lives in the stub's issue body, so a per-feature backlog view would be a text search over issue bodies: brittle, and several links all meaning the same thing. The backlog is linked once, from `<docs-root>/features/README.md`.

6b. **Post the marked gist comment on the epic issue (discovery mode only).** A discovery that right-sized to M or smaller is planned here as one epic and files **no stub**, so there is no stub body to carry its reasoning. Write the resolved decisions onto the epic issue in the same full gist form and under the same marker Phase 2b step 5 uses, so the reasoning still outlives the folder and still reaches `/nxs.decision-record`:

    ```bash
    gh issue comment <EPIC> --body-file "${RUN_DIR}/gist-epic.md"
    ```

    Anything that must outlive a discovery is copied in full into a durable artifact. A reference is never sufficient, because the folder is removed once the discovery ends.

7. **Add the new feature to the features index** when this run created the container while resolving the feature (only when the listing answered `"off"`). Append a row to the table in `<docs-root>/features/README.md` linking `<feature-path>/README.md` and its one-line capability statement. An existing feature needs nothing here.

8. **File the deferral stub: asked-for scope the reviewer left unticked.** This runs **after the epic issue and every story issue exist**, and only on the approval that filed them: nothing is created before an explicit approval selection.

    The deferred set is every **asked-for** story left unticked on the Phase 5 checklist — the ones that arrived unticked because the smallest usable version excludes them, and the ones the reviewer unticked out of it, which are the same thing once the selection is applied. It **never carries a story the drafting model added**. Model-added scope the reviewer declined is discarded and leaves no trace anywhere, because regenerating it later is cheaper than carrying it as an open item somebody has to triage.

    If that set is empty (the smallest usable version needed every asked-for story, or the reviewer took the rest), **file no stub**. An empty deferral is not an artifact.

    Otherwise file **one** stub, through **the same stub producer Phase 2b uses** (same resolved classification, same unplanned label, same work-item shape), so the thing deferred is an epic nobody has planned yet and meets this same command and this same gate when it is planned:

    ```markdown
    ---
    ref: "STUB-DEFERRED"
    title: "<Originating epic title> — deferred scope"
    labels: [<unplanned-label>]
    feature_issue: "#<FEATURE_ISSUE>"        # only when the epic names one; omit otherwise
    ---

    <one line: the capability the deferred stories together still leave unbuilt>

    ## Meta

    - **feature:** <feature-path>
    - **feature issue:** #<FEATURE_ISSUE>    <!-- only when the epic names one; omit the line otherwise -->
    - **estimate:** S | M
    - **candidate stories:** <Story Title>; <Story Title>; …
    - **source:** deferred from #${EPIC} (<YYYY-MM-DD>)
    - **deferred:** <n> story|stories
    ```

    The `deferred` line **counts the titles**: `1 story`, `2 stories`. The singular form is written when the count is one, because step 9's floor reads that line and a stub that says `1 stories` is a floor the next run does not recognise.

    It carries **story titles only**: **no acceptance criteria**, no provenance label and no ordering block. A deferred title is drafted again when it is planned, so criteria copied across would be criteria nobody approved for the epic that ships them. The `source` line names the originating epic **by issue number** (`deferred from #${EPIC}`) and **never any part of `source.md`**, which may hold anything the lead pasted.

    **Record the stub's number back onto `${DRAFT_DIR}/epic.md`'s frontmatter** as `deferral_link: "#<n>"`, the way step 1 records `link`. A re-run of a partially completed filing reads it and files no second stub.

9. **The deferral floor: a deferral that carries one story defers nothing further.** When this run is planning a stub whose `## Meta` **`deferred:` line counts one story** (`deferred: 1 story`, the singular form step 8's template writes for a count of one), file its remainder into the epic and **skip step 8 entirely**. It **defers nothing further**, whatever the necessity answer says. The request makes deferral recursive, and without a floor the tail of an initiative recedes indefinitely, each round deferring a remainder that is never built. The floor is checkable at the moment it matters and needs no history.

10. **Delete the run folder, now that filing is complete.** The epic issue exists (step 1), every story issue exists (step 4 ended `✅ Complete`), the deferral stub, if this run was going to file one, exists too (step 8, or step 9's floor said none was owed), every `nexus assets attach` call in step 4b succeeded, and, when the run has a `FEATURE_ISSUE`, the feature read-back passed for the epic and the deferral stub. Short of that, keep the folder. Everything `${DRAFT_DIR}/epic.md` and `${DRAFT_DIR}/epic.filing.md` held now exists on GitHub instead:

    ```bash
    nexus planning-dir remove --name "nxs-epic-${RUN_NAME}"
    ```

    **Skip this step** on anything short of a complete filing: step 4 printed `⚠️ INCOMPLETE`, or step 8's stub creation failed partway. Leave `RUN_DIR` exactly as it is, so a re-run of this same command finishes the filing instead of starting over — the idempotency checks in steps 1, 4 and 8 all depend on the files a re-run needs still being there.

A **promotion** needs no follow-up here beyond step 10: the stub issue *is* the epic issue now. Phase 6 populated it in place and removed the unplanned label. Nothing was created and nothing was closed, so every reference written when the scope was deferred still points at the right issue.

## Phase 7 — Report completion

Report in the run-discipline skill's layout:

- **Blocked on me:**
    - **If the creation scripts printed "Seeded github config … — review and commit"**: a repo with no `github:` block had its resolved publishing decisions (classification mode, discovered project or `none`) persisted into `.nexus/config/settings.yml`. This is a **tracked config file**, distinct from the no-queue-commit planning contract below. Tell the user to review that diff and commit it, so the fragile probe never runs again.
    - **In discovery mode**: that the discovery folder has been **consumed** and can be removed, and that removing it is a plain commit the user makes. This command does not delete it. Name it in the report only, never in an issue body or comment.
    - If the user chose `revise`: that no issues were created, and how to resume (`/nxs.epic --resume`).
    - Last, on a filing: `/nxs.decision-record <epic-issue-#>` as the next step, to produce the decision record for this epic (it resolves the epic from its issue number; there is no committed planning file). When nothing above applies, this is the one line, opening with "Nothing.".
- **Changed:**
    - Epic issue link and the created story issue numbers, plus the implementation sequence (the table from Phase 6 step 5).
    - **In promotion mode**: that epic issue `#<n>` is the same issue the stub was filed under. No second issue was created, and the unplanned label was removed.
    - **The deferral stub, when one was filed** (Phase 6 step 8): its issue number, and the story titles it carries. If none was filed, say so: either every asked-for story was ticked, or this run was planning a single-story deferral and the floor suppressed it.
    - **An attached plan**, when `--plan` was passed: that it was kept nowhere, because a single epic files no initiative.
    - **Assets**, when `--assets` was passed: each attached file with its artifact address and the issue it landed on; any declared file that no body mentioned and so was **not** attached.
    - **Nothing committed to `.nexus/queue/`**: the epic lives on GitHub issues, and the queue entry is created at close. The `epic.md` draft stayed in `RUN_DIR`, gitignored under `.nexus/tmp/planning/`, and (on a complete filing) `RUN_DIR` is now gone (Phase 6 step 10). This holds in discovery mode too: a consumed discovery folder is left exactly as it was found.
- **Found:**
    - Feature name and folder.
    - Epic title, complexity rating, and story count (with `story_type` breakdown).

---

## Epic document structure

### Line breaks — write every body unwrapped

**One line per paragraph, per bullet, per table row.** Put a newline only where a blank line or a new list item is intended; never hard-wrap prose at a fixed column. A GitHub issue body reflows to the reader's pane, so a newline mid-sentence is a break the reader actually sees. It renders as a ragged column in a wide pane and throws away the width the pane offered.

This rule applies to **every** body this command writes: the epic (below), the story bodies (Phase 6 step 3) and the stub bodies (Phase 2b step 2). It is independent of how *this* file is wrapped. That wrapping is an authoring convention for a repo `.md`, not the shape of the artifact being produced. The wrapping of the `<…>` guidance in the templates below is likewise not a model for the prose that replaces it.

```markdown
---
feature: "<Feature Name>"
feature_issue: "#<FEATURE_ISSUE>"   # only when the run has a FEATURE_ISSUE ("Naming the feature issue"); omit otherwise
feature_path: <feature-path>   # the ACTUAL resolved container from "Resolve the feature"; in intent mode written only after the Phase 5 feature question — e.g. `docs/features/onboarding` in single-repo, `features/onboarding` on a repo-root hub. Never a fixed `docs/…` literal.
epic: "<Epic Title>"
slug: <epic-slug>
created: <YYYY-MM-DD>
type: enhancement
complexity: <S|M|L|XL>   # rollup of story sizes + count + cross-story integration
complexity_drivers: [<driver>, <driver>]
concepts: []          # reading list: concept page names later stages read; filled by `nexus reading-list`, at most 7
link:                 # GitHub epic issue, set by nxs-gh-create-epic
---

# Epic: <Epic Title>

<!-- Risk banner ONLY if the user chose to proceed past a gate:
- L, chose "proceed": > ⚠️ **Utilization risk:** assessed L (1–2 weeks). Fills the sprint with no slack for overruns. Watch for scope creep.
- XL/XXL, chose "full": > ⚠️ **Scope warning:** assessed [XL/XXL]. Exceeds one sprint. Consider splitting during planning.
-->

## Description

<2–3 paragraphs: WHAT the capability does and WHY it matters. Value, not implementation.>

## Success Metrics

- <measurable, technology-agnostic criterion>

## Personas   <!-- deviations only — no table when the canonical personas apply as-is (nxs-razor §6) -->

<Deviations only. Personas are canonical in `<docs-root>/product/context.md` — the `<docs-root>` resolved in Phase 0, with the empty-prefix rule applied (so `product/context.md` on a repo-root hub, `docs/product/context.md` in a single-repo checkout). If this epic uses them as-is, write that resolved path: "Per `<docs-root>/product/context.md`." Tabulate only personas specific to this epic or deviations from the canonical set.>

## Implementation Order   <!-- drafting-time only (nxs-razor §10) — derived away at filing -->

- **<Story Title>** — blocked by: none
- **<Story Title>** — blocked by: <Story Title>; <Story Title>

## Smallest Usable Version

<the stories the smallest usable version of this capability needs, named by title, and nothing else — the necessity answer (nxs-razor §7). It reaches the filed issue and orders the digest's cut list.>

## User Stories

### Story 1: <Story Title>   <!-- label the heading too (nxs-razor §1) — `[asked: "…"]` or `[inferred]` -->

- **story_type:** user | system
- **size:** S | M

**As a** <persona>, **I want** <goal>, **so that** <benefit>.

#### Acceptance Criteria   <!-- 3–5 (nxs-razor §5); above five, add one `**Reason for <n>:**` line here -->

- [ ] **Given** <precondition>, **when** <action>, **then** <expected result>   <!-- names no mechanism (nxs-razor §6); label it `[asked: "…"]` or `[inferred]` (§1) -->
<!-- For story_type: system, at least one AC must state a measurable metric, threshold,
     or pass/fail assertion — not prose like "implement caching". -->

#### Notes

<assumptions, constraints, context — optional>

### Story 2: <Story Title>

<repeat>

## Assumptions   <!-- max 5, no escape; may be empty (nxs-razor §5); label each item (§1) -->

- <reasonable defaults chosen for unspecified details>

## Out of Scope   <!-- max 5, no escape; may be empty (nxs-razor §5); label each item (§1) -->

- <explicitly excluded; for the "full" oversized path, note deferred scope here>

## Open Questions

<[NEEDS CLARIFICATION] items — max 3. Empty if none.>
```

Notes on the shape (vs. the pre-refactor epic):

- **No three-scenario timeline table and no complexity appendix**: the rating and its drivers live in frontmatter (`complexity`, `complexity_drivers`).
- **No glossary.** Terms that name durable concepts are routed to a concept page's `aliases:` at close time (System B), not stored in the epic.
- **No Business Value section**: it is speculative generation (nobody specifies it upfront). The WHY lives in `## Description`; the measurable outcomes live in `## Success Metrics`.
- **Personas are deviations-only**: the canonical set is `<docs-root>/product/context.md`.
- **`### Story 1:` numbering is a pre-filing artifact of this draft**, which exists before any issue is created and so has no issue numbers to use. It is not the shape of a materialized epic: once the issues exist, the resolver identifies each story as `### Story #<issue>:` and the sequence table keys on `#<issue>`. Nothing downstream ever refers to a filed story by position.
- **The story headings, the sequence table, `link` and `record` all stay bare in every materialized epic, in a workspace or not.** The epic's own `issues_repo:` frontmatter (present whenever the epic was filed into a repository other than the resolving checkout) is what gives them a declared home. Qualifying them here as well would break the parse contract the line above states and every downstream reader (`/nxs.close` §1.1, the epic-verdicts reader) holds on those exact bare forms. A stage copying one of these numbers onto a different surface qualifies it *there*, per the **`nxs-issue-reference`** skill, never inside `epic.md` itself.

---

## Guidelines

### Focus

- **WHAT** users need and **WHY** (value). Avoid **HOW** (no stack, APIs, code structure).
- Each story is a conversation starter, not a complete spec. Each AC must be verifiable.
- Stay consistent with `<docs-root>/product/context.md` terminology and personas.

### Story decomposition

- Split by user action/workflow, data entity, permission level, or core-vs-enhancement.
- Order foundational stories first (core CRUD / data), then enhancements, then polish.
- **Each story is sized `S` or `M` and must not exceed M.** Split any larger story further. The story is the implementation unit, so an oversized story is split here, not filed as a big issue.

### Clarifications (max 3)

When a clarification is genuinely needed, render the context as markdown, then ask via `AskUserQuestion` (per the interaction convention): one option per answer, plus the user's "Other" for a custom answer. Stop until answered.

```markdown
## Clarification needed: <topic>

**Context:** <quote the relevant intent>
**Question:** <specific question>

| Option | Answer | Impact |
|--------|--------|--------|
| A | … | … |
| B | … | … |
```

Then call `AskUserQuestion` with option `A`, option `B` (labels = the answers, descriptions = the impact). After answers, update the epic and remove the marker.

### Links

Issues are **durable**; the queue (`.nexus/queue/…`, a close-time buffer) is **ephemeral**, because the distiller moves it into the concept store post-merge. So an issue body (and the feature nav index) must **never** link to a queue file (`epic.md`, `decision-record.md`, `close-record.md`); such a link dangles once the entry is consumed. Link only durable targets: other issues, concept pages (`.nexus/concepts/`), anchors (`.nexus/anchors/`), and persistent `docs/`. The direction is docs → issues, never issue → queue.

Any durable `.md` link placed in an issue body should be an absolute GitHub URL so it resolves from the issue. Convert repo-relative paths with the `nxs-abs-doc-path` skill:

```bash
nexus abs-doc-path "<docs-root>/product/context.md"
```

Link a feature README only when the listing answered `"off"`: in an opted-in repository the feature path points to no folder, so link the feature issue by number instead.
