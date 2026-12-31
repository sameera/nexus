---
name: nxs.epic
description: Turn a natural-language capability description into a right-sized epic with user stories and acceptance criteria, then, on approval at a decision-grade digest, file the epic and one GitHub issue per story together. Takes intent directly; no feature brief is required. Oversized scope decomposes to epic stub issues, each promoted later by its own issue number.
category: planning
tools: Read, Write, Edit, Glob, Grep, Bash, Task, Skill, AskUserQuestion
model: inherit
---

# Role

Act as a product manager and delivery lead. Turn one capability description into a bounded epic: user stories with testable acceptance criteria. When the scope is oversized, turn it into decomposition stubs for later promotion instead. You do not design or implement; that work is downstream (`/nxs.decision-record`, the engineer).

**Finish line:** the epic and one issue per kept story are filed and the Phase 7 report is printed; on a `revise` only that report is printed; on the oversized path the stubs are filed instead, and with `--from` the materialized `epic.md` is written. **Gates:** the resume-or-new choice, which also offers to finish a partly filed run (Phase 0), the right-size gate (Phase 2), the feature-name confirmation (asked once, when the run first needs the feature: after a stubs choice, or inside the approval question), and the open-questions gate and the approval digest (Phase 5).

Load the **`nxs-run-discipline`** skill before anything else. It governs how this stage runs between the gates named here.

# User Input

```text
$ARGUMENTS
```

The text after the slash command is one of:

- a **capability description** (natural language). This is the normal case.
- a **bare issue number** (`<n>` or `#<n>`), meaning **plan this epic**. Legal only while that epic still carries the unplanned label, that is, while it is an epic stub.
- **`--from #<issue>`**, which pulls an epic that is **already filed** as GitHub issues (by Nexus or by hand) into a materialized `epic.md`, so downstream stages can run against an epic not planned in this session. This is a read-only wrapper over the resolver. It plans nothing. Phase 0 handles it up front; the planning phases below do not run.
- **`--discovery <folder>`**, which **consumes a finished discovery** produced by `/nxs.discover`. The discovery doc is the intent. This is the one path by which a discovery becomes GitHub issues: `/nxs.discover` writes nothing to GitHub, so the discovery is promoted here, through the emission path this command already owns.

Any planning mode (intent, promotion or discovery) may also carry **`--assets <path>[,<path>…]`**: local files (a diagram, a screen mockup, a sketch) the filed issues should carry. The flag is repeatable and its value comma-separated. Strip every `--assets` token and its value before reading the rest of `$ARGUMENTS`. Keep the paths **exactly as written**. Load the **`nxs-assets`** skill before handling it. `--assets` is meaningless with `--from` (a pull drafts nothing) and is refused there.

**`--plan <path>`** names a design plan the lead wrote in a planning session held outside Nexus. The plan feeds the decomposition, and it travels with the initiative when one is filed. Strip the `--plan` token and its value before reading the rest of `$ARGUMENTS`. `--plan` is accepted only in intent mode and discovery mode, because only those modes can file a new initiative. Promotion mode and `--from` refuse it: say that a plan is attached only when a decomposition files a new initiative, and that a plan for an initiative that already exists is attached by hand. Then stop, before anything is drafted.

The flag selects the operation; it is never inferred from the shape of the argument. A bare number always means "plan this epic"; `--from` always means "load this already-planned epic"; `--discovery` always means "consume this finished discovery". **Any other input is a capability description**. There is no slug lookup, because a stub's issue number is its only identifier.

Empty input is an error: ask the user for a capability description (or a stub's issue number) and stop.

# What this command does (read once)

- **No feature brief precondition.** It takes intent directly. The feature container is an _output_: if one is not already in context, infer a name, confirm it once, and scaffold it. The confirmation waits until the run first needs the feature, which is at filing, so drafting never waits on it. No human pre-authors a brief before planning.
- **Underspecified scope is referred to discovery.** The right-size phase tests sharpness before it measures size. An intent whose functional goals cannot be stated stops there and recommends `/nxs.discover`, with an explicit override. Big-but-clear is a different problem and keeps the decomposition path below.
- **A finished discovery is promoted here.** `/nxs.discover` resolves decisions and writes nothing to GitHub; `--discovery <folder>` turns those resolved decisions into issues through the same emission path everything else uses.
- **A stub is an epic issue, so every epic query filters it out.** The whole cross-feature backlog is one query (open issues carrying the unplanned label) and its exclusion is one negated filter. Any query here or downstream that enumerates epics for **planned** work carries that negation; ask for it (`nexus config backlog-query --form exclude`) rather than writing the label by hand.

## Planning invariants

Two rules hold on every path of this command, `--from` included. Where a phase says "(Planning invariants)", it means this section.

- **Planning commits nothing.** The GitHub issues are the source of truth. The draft lives only in the run folder, under the gitignored `.nexus/tmp/planning/`. An initiative's planning context is kept on the initiative issue, not in the repository. Never create anything under `.nexus/queue/`: the queue entry is created at close (`/nxs.close`), and later stages rebuild the epic from its issue number.
- **Nothing is written to GitHub before the lead's explicit choice at a gate.** That covers every issue, comment, label, link and published asset.

## Interaction convention — actionable choice gates

Every explicit-choice point in this command is presented through the **`AskUserQuestion`** tool, **not** as a free-text prompt the user has to read and type a reply to. That covers the finish, resume and feature-name confirmations, the right-size gates, clarifications, and the approval digest. The tool renders one selectable option per line, each with a short description, in both the VS Code extension and the terminal.

At each gate:

1. Render any context first as ordinary markdown (the digest, the assessment table, the clarification context, the proposed split).
2. Then call `AskUserQuestion` with **one option per choice**. Use the canonical verb named at that gate as the option label (`approve`/`revise`, `proceed`/`split`, `stubs`/`full`, `split-initiative`/`split-flat`, `stubs-initiative`/`stubs-flat`, clarification `A`/`B`, `finish`/`resume`/`new`) and put the action's effect in the option description.
3. Act on the selected option. The user can always pick "Other" to give a custom answer (e.g. a different feature name, or a clarification answer not in the list).

The option tables shown at the gates below describe each choice's impact. That detail is the context you render in step 1; the `AskUserQuestion` call in step 2 is what the user actually clicks.

## Prose convention — human-facing artifacts

Two content rules apply to every human-facing artifact this command drafts. Write concrete, not abstract: "there are two copies of the record; one can go stale", never "state duplication risks divergence". Add nothing: every sentence carries a fact, a decision or a consequence. The six form rules sit in a rule block directly above the step that writes the draft, where you are about to write. Draft plainly the first time. There is no translation pass, no pre-translation copy and no verify step on an artifact this command authored. File the drafted file verbatim.

## Scope convention — the razor

Before drafting anything, load the **`nxs-razor`** skill. It owns the provenance rule, the counted limits, the content rules and the gate conventions. Where a phrase below and the skill disagree, the skill wins. `nexus razor-check` enforces the skill's numbers.

Two obligations land in this command's phases:

- **Phase 4 materializes the run's source text** to `${DRAFT_DIR}/source.md` before any item is labelled.
- **Phase 6 files from a derived body**, not from the labelled draft.

Run the phases in order.

## Phase 0 — Resolve entry mode

**`--from #<issue>` short-circuit (handle first, before anything else).** If `$ARGUMENTS` contains `--from` (string-matched, like `--resume`) followed by an issue reference (`#<n>` or `<n>`), this is a **pull**, not a plan. Do not draft, do not run the right-size gate, do not file anything:

1. Run the resolver with the epic-vs-story guard on:

    ```bash
    nexus epic-resolve --epic <n> --require-epic
    ```

2. **On a non-zero exit** the resolver printed a diagnostic on stderr (`epic-resolve <problem>: <message>`). Report it verbatim and stop. In particular, `not-an-epic` (the number is a story sub-issue), `epic-not-found` (no such issue), `is-an-initiative` (the number is an initiative, which is a planning container and never an epic; name one of the epics under it), and `epic-not-planned` (the number is a backlog stub, which has nothing to load; offer `/nxs.epic <n>` to plan it) each name why. **No `epic.md` is produced** on failure.
3. **On success** it printed `{ epic, targetRoot, outPath }`: a materialized `epic.md` at `outPath` under the gitignored `.nexus/tmp/`. Report in the run-discipline skill's layout, then **stop**:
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

**Assets intake (when `--assets` was passed, before anything is drafted).** Run the check of **`nxs-assets`**, naming every declared path exactly as the lead wrote it:

```bash
nexus assets check --asset <path> [--asset <path> ...]
```

- **Non-zero exit → stop before drafting and report the diagnostic verbatim.**
- **`{ "state": "unsupported", … }`** → say once on the console that assets are unsupported here because no `asset-store` is declared. Set `ASSETS = none` and draft with no reference to the files.
- **`{ "state": "declared", repo, branch, visibility, renderer, assets }`** → record `ASSETS` (the declared paths, in the order given), `ASSET_STORE` (`repo`, plus `@branch` when one is set), `ASSET_VISIBILITY` and `ASSET_RENDERER`.

**Plan intake (when `--plan` was passed, before anything is drafted).** Check the plan, naming it exactly as the lead wrote it:

```bash
nexus initiative-context check-plan --plan <path>
```

- **Non-zero exit → stop before drafting and report the diagnostic verbatim.**
- **Success** → record `PLAN` (its `path`), `PLAN_NAME` (its `name`, shown at the gate) and `PLAN_KEPT_AS` (its `keptAs`, the file name the context keeps it under).

Read the plan in full. It is part of the intent this run sizes and decomposes: the split, the objective and the reach statements may draw on it as they draw on the typed description.

1. **Resume check.** Run it before anything is created. List every run folder this checkout is currently holding:

    ```bash
    nexus planning-dir list
    ```

    For each name it returns, read `<repo-relative path>/epic.md` if present. A run is **partly filed** when any of these is true:

    - the draft's frontmatter has a `link`;
    - `epic.filing.md` records a `link` the draft does not have yet;
    - `epic-filing.json` says `"written": true`, so writing to GitHub began.

    Every other draft is an **unfiled draft**. For each partly filed run, make a checking call with no numbers:

    ```bash
    nexus epic-file --stop-before-filing --draft "<path>/epic.md"
    ```

    Never make it on an unfiled draft here, because it would apply the ticked set before anyone approved it. Change nothing else in any run folder before the lead answers.

    Report each run's path. For a partly filed run, name its epic issue from `epic` (or say that none exists yet), what is filed (`featureIssue`, `stories`, `deferralStub`) and each `remaining` step. When the result holds `refusals`, give each reason and say that the run cannot be finished until it is mended.

    Then ask **one question** (per the interaction convention), partly filed runs first:

    | What the folders hold | Choices |
    |---|---|
    | only partly filed runs | `finish`, `new` |
    | only unfiled drafts | `resume`, `new` |
    | both | `finish`, `resume`, `new` |

    When there are more runs than the question can show, list every run above the question and have the lead name one. With no run of either kind, ask nothing and continue.

    - `finish` → "Finishing a partly filed run" below.
    - `resume` → set `RUN_DIR` to that folder's path, load its draft, **recover its asset state** (below), and skip to Phase 5.
    - `new` → continue. Leave each listed folder as it is. Phase 1 gives this run its own.

    `--resume` skips the question only when exactly one run can be continued and it is an unfiled draft.

    A folder with no `epic.md` holds no draft. A run that stopped with only an `outline.md` is not an unfiled draft, so do not offer it.

    **A typed issue number.** When `$ARGUMENTS` is a single bare integer, look for its run before step 3 judges the unplanned label. A run matches when its epic is that issue, or the `promote` of its `epic-filing.json` is. Name the matching run first. On `new` for a stub that a partly filed run already promoted, step 3 reports the issue as already planned.

    A draft abandoned mid-run needs no cleanup: the filing only ever removes the run folder it files from.

   **Recovering asset state on resume.** Look for `assets.json` in the draft's folder, the intake result Phase 4 stores beside `epic.md`:
   - **Present** → load **`nxs-assets`**, then re-run the intake step with the `path` of every entry in its `assets` list, in order (`nexus assets check --asset <path> [--asset <path> ...]`), and handle its result exactly as the assets intake above does: a non-zero exit stops the run and reports the diagnostic, `unsupported` sets `ASSETS = none`, `declared` sets the four values.
   - **Absent** → the run that drafted was not passed `--assets`. Set `ASSETS = none`.
   Never derive the declared list from the draft's prose.
2. If `$ARGUMENTS` is empty (and not resuming) → ERROR. Ask for a capability description or a stub's issue number. Stop.
3. Decide **promotion** vs **intent**. The rule is purely syntactic, then checked against issue state:
    - `$ARGUMENTS` is a **single bare integer**, optionally `#`-prefixed, and no `--from` was passed → **promotion mode**. Resolution reads issue state only and never globs the docs tree:

        ```bash
        gh issue view <n> --json number,title,body,labels,state
        nexus config resolve unplanned-label
        ```

      The issue must exist, be **open**, and carry the resolved unplanned label. If it does not (closed, no such issue, or already planned), report **why** it is not promotable, name `--from #<n>` as the way to load an already-planned epic instead, and **file nothing**. Otherwise seed Phase 3 from the stub's body: the functional goal, the estimate, and the candidate story-group titles. Read `feature`/`feature_path` from the body's meta block, and the `feature issue` line when the Meta carries one. Record `PROMOTE = <n>`.

      **Promotion under an initiative also reads the initiative's kept context.** Before anything is drafted, look the context up:

        ```bash
        nexus initiative-context lookup --issue <n>
        ```

      - **`context-changed` → ask the lead to accept or restore.** The diagnostic names the initiative. Preview the edit with `nexus initiative-context restamp --issue <initiative>`. Show the lead every change it prints: the part (or the body), the editors, and the diff. When `baseline` is `not-found`, say that the filed version is no longer in the edit history, so the diff shows the whole context as new. Ask once: accept the edited context, or stop and restore it. On accept, run `nexus initiative-context restamp --issue <initiative> --accept <token>` with the preview's token, run the lookup again, and continue from its result. On stop, or when no lead can be asked, stop before drafting and report the diagnostic verbatim. A non-zero restamp exit stops the run the same way; report it verbatim.
      - **Any other non-zero exit → stop before drafting and report the diagnostic verbatim.** Draft nothing.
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

**When a promoted stub proves oversized.** Phase 2 sizes a promoted stub from its outline, like any run. When the rollup is above M and the lead chooses stubs, emit fresh stub issues (Phase 2b). Then close the original **as not planned** with a comment naming its successors. Never close it as completed: nothing was delivered.

**When that stub sits under an initiative**, its successors join the same initiative. Before the right-size question is asked, read the stub's parent and what the parent carries, and resolve the initiative marker (`nexus config resolve classification`, `nexus config resolve initiative-label`, `nexus config resolve initiative-type`):

```bash
gh api graphql -f query='query($o:String!,$r:String!,$n:Int!){repository(owner:$o,name:$r){issue(number:$n){parent{number issueType{name} labels(first:100){nodes{name}}}}}}' -f o=<owner> -f r=<repo> -F n=<n>
```

The parent is an initiative when it carries the resolved marker: the issue type under `types`, the label otherwise. Then each successor names that same initiative as its `parent:` in its work item, and step 4's filer attaches it and checks the parent as it does for any stub. Propose no objective: the Phase 2 gate offers the single `stubs` option, as for a one-goal split. File no second initiative. Do not edit the initiative's body: its order keeps naming the closed original, whose closing comment names the successors. Add `--keep-manifest` to step 4's `nexus create-story` command, so the ledger at `${RUN_DIR}/.nxs-created.json` survives a `✅ Complete` batch. A parent link that fails only warns, so a batch can report `✅ Complete` with a successor still unattached. After step 4, confirm every successor is one of the initiative's children, by the read-back and repeat that "Under an initiative" describes. In that read-back, `INITIATIVE` is the parent's number from the query above, and `<owner>/<repo>` is the stub's own repository. Run step 6 only once every successor is confirmed. Short of that, keep the run folder: a repeat of step 4 without its ledger would file every successor a second time. Any other parent, or none, files the successors flat, exactly as before.

```bash
gh issue comment <n> $REPO_ARG --body "Larger than one epic on planning. Re-decomposed into #<a>, #<b>, #<c>."
gh issue close <n> $REPO_ARG --reason "not planned"
```

`$REPO_ARG` is `-R <repo>` for the resolved `epic-repo` (empty when that resolves to nothing). The stub and every successor it names live in the same repository, so one resolution covers both calls.

### Finishing a partly filed run

The answer `finish` is the lead's consent to the remaining writes, because the earlier session's approval chose the filed set. Ask no approval question, and skip Phases 1 to 5. Set `RUN_DIR` to that run's folder and `DRAFT_DIR="$RUN_DIR"`. When its checking call held `refusals`, handle them as Phase 6 step 3 says first.

1. **A run whose `epic-filing.json` says `"written": true`** holds its approved content. Supply nothing.
2. **Any other partly filed run** was left half filed by the stage before `nexus epic-file` took over filing. Write the caller's file (Phase 6 step 1) from what the folder holds: `labels` for each story without an issue, and in discovery mode `decisions`, taken from `gist-epic.md` when the folder holds it and from the resolved decisions in `source.md` otherwise. Then repeat the checking call and act on its `refusals` and `toSupply` as Phase 6 step 3 says. Its `filedSet` needs no comparison and no second gate run.
3. Do Phase 6 steps 4 and 5, then Phase 7.

## Phase 1 — Establish the run folder

This phase asks nothing. The feature is resolved later, under "Resolve the feature", because nothing before filing reads it.

**Establish the run folder (`RUN_DIR`), once, before the right-size gate decides whether this run drafts an epic or a set of stubs.** Everything the run will file from — the draft, the materialized source text, the derived filing body, and, on the decomposition path, the stub work items — lives in this one folder, and its name is fixed for the life of the run:

- **Promotion mode** → `RUN_NAME = <PROMOTE>` (the stub's own issue number).
- **Discovery mode** → `RUN_NAME = <the discovery folder's slug>` (the last path segment of `DISCOVERY`).
- **Intent mode** → `RUN_NAME = <intent-slug>`: a short kebab-case slug of the capability description. It names the folder only. The epic's own `slug:` is decided in Phase 3 and may differ.

**A listed run keeps its folder.** When a run listed in Phase 0, partly filed or an unfiled draft, holds `nxs-epic-${RUN_NAME}`, add `-2`, then `-3`, to `RUN_NAME` until the name is not in use. A new run never uses the folder of a listed run.

```bash
nexus planning-dir ensure --name "nxs-epic-${RUN_NAME}"
```

Capture the `path` it prints as **`RUN_DIR`**. It is repository-relative, under the gitignored `.nexus/tmp/planning/`, never renamed once created, and every later phase in this run reads and writes inside it and nowhere else.

## Resolve the feature

The feature is an _output_ of planning, and nothing before filing reads it: sizing, drafting, the reading list and the epic gate never use it. So the run resolves it at the last point that still lets the lead consent to it, and never makes drafting wait on it:

- **Promotion mode and discovery mode** → the feature is already recorded (steps 1 and 2 below), so nothing is asked, except as "A source that names no feature" below says. Resolve it, and run the feature issue lookup, straight after Phase 1, so the stubs consent and the digest can show the feature line.
- **Intent mode, stubs path** → ask the feature question straight after the lead picks a `split-*` or `stubs-*` option at the Phase 2 gate, before Phase 2b writes any stub work item.
- **Intent mode, epic path** → ask the feature question at the Phase 5 approval digest, in the same `AskUserQuestion` call as the approval choice. One stop carries both answers.
- **A source that names no feature** → this applies only where the listing below did not answer `"off"`. A promoted stub or a discovery that names no feature (no feature issue and no feature path) is asked the feature question, as intent mode is: at the Phase 2 stubs choice, or in the approval question. One that names only a feature path keeps that path as the answer, and the lookup finds or files its issue. A feature issue in another repository counts as none. A source that names a feature is asked nothing.
- **A resumed draft** → its frontmatter may already carry `feature` and `feature_path`. Offer that feature as the default answer.

Whenever the feature question was asked, write `feature` and `feature_path` into the draft's frontmatter straight after the answer (on the epic path), and run the feature issue lookup below before anything is filed. The steps below say how the feature is found and what the question offers.

The feature records where the epic belongs. The draft records it in its `feature`/`feature_path` frontmatter, and that frontmatter is carried onto the epic issue's meta block at filing, so the resolver recovers it. The feature nav index, written at filing (Phase 6), links the epic issue from the feature container.

**List the features first.** Ask the listing command once, before any step below. It applies the opt-in itself; never decide it here:

```bash
nexus feature-issue features
```

- On `"off"`, features are recorded in the docs tree: run the steps below, reading the feature folders and `<docs-root>/features/README.md`.
- On any other answer, the repository records features as issues. **Read no feature README and no features index in this run.** Match features only against the `features` list it printed. A non-zero exit stops the run with nothing filed: report its stderr line.

1. **Promotion mode** → already resolved: the `feature_path` recorded in the stub issue's meta block. When "A source that names no feature" above applies, go to step 4 instead. When the listing answered `"off"`, create the directory if it does not exist (a stub writes nothing to the tree, so a feature whose first epic is a promotion has no container yet). Continue.
2. **Discovery mode** → already resolved: the `feature_path` recorded in the discovery doc, confirmed once when the discovery was started. When "A source that names no feature" above applies, go to step 4 instead. When the listing answered `"off"`, create the directory if it does not exist. A per-stub override is offered in Phase 2b; nothing is re-confirmed here.
3. **Intent already inside a feature** → when the listing answered `"off"`, if the user referenced a `<docs-root>/features/<name>/` path or has a file open under one, use that feature.
4. **Otherwise infer, and ask the feature question once**:
    - When the listing did not answer `"off"`, first match the intent against every listed feature, open or closed. Offer the best match in the one confirmation below, by its name and `#<number>`. Name a feature whose `retired` is true as retired, and never put a retired feature forward as the default. When the lead confirms a **listed feature**, use its `featurePath` as `<feature-path>`, take its name and `statement` from the listing, and pass its number to the lookup below as `--named "<N>"`: that issue is the feature issue, and no second one is filed. When nothing matches, or the lead names a new feature, continue with the bullets below.
    - Derive a feature **name** (Title Case) and **slug** (kebab-case) from the intent.
    - Let **`<feature-path>`** be the resolved container: `<docs-root>/features/<slug>` (empty-prefix rule: `features/<slug>` on a repo-root hub). This exact string is what you record in `feature_path` and derive `README.md` from.
    - Ask the **feature question**: _"File this under feature **<Name>** (`<feature-path>/`)? Accept, or give a different name."_ Offer the best match first. When the listing did not answer `"off"`, each option's description says what filing will do with it: reuse feature issue `#<N>`, or file a new feature issue. That description is the lead's consent to the new feature issue. Accept the lead's correction if any. Where the question is asked is set out above.
    - When the listing answered `"off"`, ensure the directory exists (`mkdir -p <feature-path>`) once the feature is answered; the feature nav index is written there at filing. Otherwise create nothing: `<feature-path>` is only the feature's recorded name, kept for repeat runs, the migration and the asset folder name, and it points to no folder. **Do not write `README.md` here.** The feature nav index is written only once the epic is filed as a GitHub issue (Phase 6), so it links directly to the issue rather than a draft that must be updated later. Record the feature **name** and a **one-line capability statement** for that later write.

### Feature issue lookup

Look up the feature issue once for each distinct feature path the run files under (discovery mode can give stubs different features), as soon as that feature is known: in promotion and discovery mode straight after Phase 1, before the Phase 2 gate; in intent mode, and when the source names no feature, straight after the feature question is answered, before anything is filed. The command applies the opt-in, the marker and the lookup order itself; never decide any of them here:

```bash
nexus feature-issue lookup --feature-path "<feature-path>" \
    --ledger "${RUN_DIR}/feature/.nxs-created.json" \
    [--named "<N>"]     # promotion mode, when the stub's Meta names a feature issue,
                        # or the listed feature the lead confirmed
```

Keep the `line` it prints for the digest and the stubs consent text, and act on `outcome`:

- **`off`**: `github.features` is `docs` or unset. Run exactly as without features as issues: no feature line anywhere, no feature batch, nothing else changes.
- **`no-type`**, **`unknown-mode`** or **`type-missing`** (exit 1): the repository set `github.features: types` and names no feature issue type, set `github.features` to a value other than `docs`, `types` or `labels`, or the epic repository does not have the type it names. Stop before anything is filed, say `line`, and **file nothing, not even the epic**. Never fall back to a label.
- **`file-new`**: no feature issue records this feature path, whether or not a README exists there. This run files one, in the feature batch, after the approval or the stubs consent. Keep `classification`, `label`, `type` and `ref` from the output for that batch.
- **`reuse`**: `issue` is the feature issue to use, open or closed as `state` says. File no feature issue.

Any other non-zero exit stops the run: report the stderr line and **file nothing**. Never file a feature issue by hand to get past it.

**The feature batch.** It is filed on the stubs path only. On the epic path, write no work item: the filing command files the feature issue from the draft (Phase 6). On `file-new`, only after the lead consented to the stubs (Phase 2b), and before the epic, any initiative and any stub, write the work item and file it as its own one-item batch with a kept ledger:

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

If it exits non-zero, still file the epic and stubs, then report the run incomplete and keep the run folder; a repeat closes the issue without filing another. A reused feature issue, open or closed, is left in its state: never close or reopen a feature issue this run did not file. The final read-back confirms the new feature issue is closed: when this run filed it, pass `--filed` to the read-back below. The work item has no parent and no labels, and `--classification` files it in the feature mode whatever the epics use, so the issue carries only the feature marker. It is filed into the epic repository. `--issues-repo` names that repository, because the filer otherwise files into the story repository, and the lookup, the epic filer and the read-back all look for the feature issue in the epic repository. The kept ledger is what makes a repeat reuse it: the next lookup reads `--ledger` first and answers `reuse`. Read its number from the ledger under the `ref` the lookup printed. If the filing is `⚠️ INCOMPLETE`, or the filer warned that the feature's issue type was not found, stop and report the run incomplete: file no epic and no stub until the feature issue exists and carries its marker. With several feature paths, file each path's batch in its own folder, `${RUN_DIR}/feature-<n>`, and pass that folder's ledger to its lookup.

**Naming the feature issue.** Once a feature issue is known, from `reuse` or from the feature batch, call its number `FEATURE_ISSUE`. Every epic and stub this run files under that feature path names it beside the feature path, and is linked to it by the filer:

- The epic draft's frontmatter carries `feature_issue: "#<FEATURE_ISSUE>"` beside `feature_path`. Write it before Phase 6 calls the filing command, so it reaches the issue's meta block, where every later rebuild of the epic finds it.
- Each stub work item, including the deferral stub and the successors of a split stub, carries `feature_issue: "#<FEATURE_ISSUE>"` in its frontmatter and a `- **feature issue:** #<FEATURE_ISSUE>` line under `- **feature:**` in its Meta.
- A promoted stub's epic names the feature issue its stub named.

On `off` there is no `FEATURE_ISSUE`: write neither the key nor the line. Never make the feature issue a `parent:`. The link is a relates-to link, and the filer adds it itself, after the issue is recorded, once it has checked that `FEATURE_ISSUE` reads as a feature; a batch naming any other issue is refused with nothing created. A link that fails only warns, so the run checks the links after filing.

**Read-back.** On the epic path the filing command reads the links back itself. After the stub filing that names `FEATURE_ISSUE` reports `✅ Complete` (Phase 2b step 4), confirm the feature issue lists every stub of this run:

```bash
nexus feature-issue check-related --feature "#<FEATURE_ISSUE>" --issues "<n>,<n>,..." [--filed]
```

Add `--filed` when this run filed `FEATURE_ISSUE` (the lookup answered `file-new`): the read-back then also reads its state and exits non-zero while it is open. Never pass it for a reused feature issue, whose state this run leaves alone. A non-zero exit means a link is missing or could not be confirmed, or the feature issue this run filed is still open: report the run incomplete, name the missing issues or the open feature issue, and **keep the run folder**. Repeating the same filing adds the missing links and files nothing twice.

## Phase 2 — Right-size gate (MANDATORY STOP)

This is the run's only sizing step. It runs for a typed intent, a promoted stub and a finished discovery, before any part of the draft. Size the scope yourself, from an outline of its stories. This is a judgment step. Read `<docs-root>/product/context.md` and `<docs-root>/system/stack.md` (the `<docs-root>` resolved in Phase 0) if present, to calibrate against existing patterns.

### Sharpness precondition — is this intent underspecified? (intent mode only)

**This runs before the outline**, because sizing an intent nobody can state is a guess dressed as a measurement. It separates two problems the size rubric alone cannot tell apart:

- **Oversized**: big but clear. The split is knowable now. The L/XL/XXL path below handles it.
- **Underspecified**: foggy. The split itself hangs on decisions nobody has made, so pre-slicing it into work-shaped stubs is speculative over-generation.

**The test is the stub shape itself.** Attempt the decomposition below and ask: can **each** functional goal be stated as a one-line goal, with an S or M estimate, and with candidate story titles? If decomposition cannot produce that shape, the intent is **underspecified**, not merely oversized. The test adds no new machinery, because that shape is already the output the decomposition step must produce.

**When does this fire.** For a typed intent only, before the outline. In **promotion mode** and **discovery mode** the gate does **not** fire: a promoted stub was already discovered, and a consumed discovery is the output of the very thing this gate refers people to, so firing there would deadlock the work discovery itself produced.

**If the goals are sharp**, every one of them, this precondition adds **no interaction at all**. Say nothing about it and continue to the outline below. A sharp, right-sized intent must see exactly the run it sees today.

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
- **override** → continue to the outline below, unchanged.

**Wait for the lead's choice** (Planning invariants). The override exists because the sharpness call is a judgement the lead owns. A hard refusal would make a false positive unrecoverable, leaving the lead to reword the intent until the model relented.

### The outline

Write the outline to `${RUN_DIR}/outline.md` before any part of the full draft exists. It replaces any outline an earlier run left in that folder, and you never size from an outline this run did not write.

Each entry is one line: the story title, its size of S or M, and the stories it waits on by title, or `none`.

```markdown
- <Story Title> · <S|M> · waits on: <Story Title>; <Story Title>
- <Story Title> · <S|M> · waits on: none
```

The outline holds those lines and, once rolled up, the complexity. It holds no description, no acceptance criterion and no other part of the draft. Take its stories from the source of the entry mode, as Phase 3 step 2 reads it: the smallest set of independently deliverable stories. A story that would exceed M is split here.

### Sizing rubric

| Size | Duration | Characteristics |
| ---- | -------- | --------------- |
| **S** | 1–2 days | Single service, existing patterns, no new infra, low risk |
| **M** | 3–5 days | Multiple files, minor schema changes, 1–2 integrations |
| **L** | 1–2 weeks | New service / major refactor, migrations, 3+ integrations, cross-team |
| **XL** | 2–4 weeks | Architectural shift, large migrations, new infra, phased rollout |
| **XXL** | 1–3 months | Feature-scale program: multiple architectural shifts or workstreams |

Weigh distinct components, data entities, integration points, non-trivial NFRs (security, performance, observability), and known unknowns. Record the rating and its **drivers**; they go into the epic frontmatter (`complexity`, `complexity_drivers`).

### The rollup

The epic's size is **not** guessed top-down. It is the **rollup of its story sizes**: the dominant story size (S ≈ ≤1 day, M ≈ 1–3 days), the **story count** and **cross-story integration**, read against the table above. A handful of S stories is an S/M epic. Many stories, or several M stories with heavy interlock, roll up to L/XL.

**Roll the outline up once.** End `outline.md` with the line `complexity: <S|M|L|XL|XXL>`, and record the drivers. Then act on the result:

| Outline rollup | Next step |
| --- | --- |
| **S** (1–2 days) / **M** (3–5 days) | No question. Write the full draft (Phase 3). |
| **L** (1–2 weeks) | **Soft gate.** Ask once. It fits a sprint but fills it with no slack for overruns. Present the assessment + utilization-risk warning, then **MANDATORY STOP**: proceed only on explicit confirmation, with decomposition offered as the safer alternative. |
| **XL** (2–4 weeks) / **XXL** (1–3 months) | Ask once. Present the assessment + proposed split, then **MANDATORY STOP** for a choice. XXL is feature-scale: recommend feature-level planning over a single epic. |

The right-size question is asked at most once in a run, and no later step returns to it. A resumed draft goes to the digest and never meets it.

When **L/XL/XXL**, group the outline's stories into right-sized functional goals using the rules below, then present the assessment and the proposed split. For **L** the split is the *alternative*; for **XL/XXL** it is the *expectation*.

### Decomposition (L/XL/XXL)

- Split by **functional goal**: a shippable, independently reviewable slice of capability. Never split by layer (no "backend goal" + "frontend goal").
- **Each goal must be ≤ M.** Split further if a goal still reads L or larger. If one genuinely cannot drop below M, mark it `M`; it re-sizes when promoted.
- Give each goal: a kebab-case **slug**, a one-line **goal**, an **S/M estimate**, **blocked_by** ordering (foundational goals first, referenced by slug), and **candidate user-story group titles** (titles only, no acceptance criteria).
- Prefer the fewest viable goals. A clean L often splits into 2–3 goals, not 6. Do not pad.

Then offer. Use the variant matching the assessed size. Apply **the story count warning** (Phase 3), counted on the outline: show it above the options and in the question text.

**The question shows the outline.** Show the outline above the options. The question text carries the complexity, the outline, and the count warning when there is one, because text shown before a question is not always on screen when the lead answers. The outline takes one line per story: its title, its size and the stories it waits on.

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

**The kept context.** On acceptance the run keeps a planning context for the initiative on the initiative issue itself, and the initiative body carries the context summary. The context stays in the body, collapsed below the summary, when the whole body fits the issue body limit; otherwise the body says how many parts there are and the context is posted as numbered comments on the initiative. It is never split between the two. The context holds only text the lead supplied or saw at this gate: the gate-shown text above (the split table, the objective, the order with its reach statements, the split reasoning, the deferred scope and the context summary); in discovery mode, the discovery document and every resolved ticket; and an attached plan. The split reasoning and the deferred scope are shown here for that reason. A sentence the lead did not see at this gate is never kept, because a later promotion treats the context as part of what the lead asked for. The lead's typed capability description is never kept: it may hold a pasted secret, and the run's source text never leaves the run folder.

The order respects every `blocked_by` edge between the goals; break a tie by the split's own order. Each reach statement is **cumulative** and in plain words, never a percentage. The last one says the objective is reached. The lead accepts or declines the objective, the order and the reach statements as **one unit**. An "Other" answer that rewords the objective counts as accepting it, in the lead's words.

Repeat the proposal inside the `AskUserQuestion` call itself: the objective and the attached plan's file name in the question text, and the split table, the order with its reach statements, the split reasoning, the deferred scope, the context summary and the sentence saying where the full context is kept in the description of each initiative option. Markdown rendered before the call is not always on screen when the lead answers, and the lead must not consent to a sentence they could not see.

Declining needs no reason and is not an error. Do not ask why, and do not argue for the objective.

**No other path proposes an objective.** The deferral stub (Phase 6), the stubs `nexus close` files for deferred scope (however many), the intake lane's follow-ups, a one-goal decomposition and the successors of a stub that already sits under an initiative ("When a promoted stub proves oversized") each file their stubs flat, with no proposal and no initiative.

**An attached plan with no initiative.** A plan is kept only when an initiative is filed. When a plan is attached and no initiative is filed, the plan was kept nowhere, and the run says so in its completion report: "the attached plan <PLAN_NAME> was kept nowhere, because no initiative was filed". That holds when the lead declines the initiative with a flat choice, when this repository cannot mark an initiative, on a one-goal split, and when the scope fits a single epic (`proceed`, `full`, or a scope sized M or smaller that never reached a split).

**The feature line.** In promotion and discovery mode the feature is known before this gate. When the feature issue lookup printed a non-empty `line`, show it above the options and repeat it in the description of every `split` and `stubs` option, so the stubs consent covers whether a new feature issue is filed or which existing one is used. In intent mode, and when the source names no feature ("Resolve the feature"), the feature is not known yet, so show no feature line here: the feature question that follows a `split` or `stubs` choice carries that consent instead (Phase 2b).

**Do NOT proceed without an explicit choice.** Nothing is created on GitHub before it, and no context is kept anywhere before it.

- **proceed** (L) → Phase 3, and include the utilization-risk banner in the epic.
- **split-flat** (L) / **stubs-flat** (XL/XXL), or the single `split` / `stubs` of a one-goal split → Phase 2b, filed flat: exactly the issues, labels and links a flat filing files, with no initiative and no parent link. No context is kept anywhere, not even in the run folder.
- **split-initiative** (L) / **stubs-initiative** (XL/XXL) → Phase 2b, which files the initiative before the stubs and keeps its context.
- **full** (XL/XXL) → Phase 3, and include the scope-warning banner in the epic.

## Phase 2b — Emit decomposition stubs (oversized path)

File **one open GitHub issue per functional goal**. A stub is not a third kind of issue: it is an **epic that has been identified but not yet planned**, so it carries the repository's declared epic classification plus exactly one label denoting that unplanned state. Write **no** `backlog.md`; the issue is the stub.

The stub choice at the Phase 2 gate (`split-*` or `stubs-*`) is the consent for this filing (Planning invariants).

**In intent mode, ask the feature question first.** The stubs choice is the first point this run needs the feature. Ask it now, as "Resolve the feature" describes, then run the feature issue lookup. Its answer, with the option description that says whether a new feature issue is filed, is the consent for the feature issue. Wait for that answer before the lookup and the filing. Where features are issues, do the same, at this same point, for a promoted stub or a discovery that names no feature ("A source that names no feature" under "Resolve the feature"). When the promoted stub or the discovery names a feature, ask nothing.

1. **Resolve the classification and the unplanned label** (never hard-code either):

    ```bash
    nexus config resolve epic-label
    nexus config resolve epic-type
    nexus config resolve unplanned-label
    ```

2. **Write one transient work-item per stub** into `RUN_DIR` (never under `<feature-path>`), named `STORY-STUB-<NN>.md`. No `parent:` key on a flat filing. A stub is a sub-issue only of an initiative, and never of an epic: `nexus close` blocks on an epic's open sub-issues, so a stub under an epic would block that epic's close. Only the initiative choice adds the key (see "Under an initiative" below):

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

    In **discovery mode** the `feature` value defaults to the one recorded in the discovery doc, or to the lead's answer when the doc names none; ask for a per-stub override only where a goal plainly belongs to a different feature. The `source` line reads `discovery of "<destination>" (<YYYY-MM-DD>)` instead of `decomposition of …`, and it names the destination, **never a path into the discovery folder**, which is removed once the discovery ends.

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

Never write the run's `source.md` or the lead's typed capability description into the context, in any form. The run's `outline.md` is never a context file either.

**Before step 4, file the initiative**, as its own one-item batch in its own folder inside `RUN_DIR`. An initiative is a planning container, not an epic: it carries the initiative marker resolved at the gate and nothing else, so neither the epic classification nor the unplanned label. It has no parent.

**Render the body with its context.** Join the context files from the run folder into `${RUN_DIR}/initiative/context.md`, each under a heading that names its source. Write the body text of the template below (everything after its frontmatter, ending with the context summary) to `${RUN_DIR}/initiative/summary.md`, then render:

```bash
nexus initiative-context render --body "${RUN_DIR}/initiative/summary.md" --context "${RUN_DIR}/initiative/context.md" --dir "${RUN_DIR}/initiative/rendered"
```

Keep the `parts` and `where` it prints: `parts` decides whether there is anything to post below, and `where` is what the completion report says. Use `rendered/body.md` as the work item's body in both cases.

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

The kept ledger, `${RUN_DIR}/initiative/.nxs-created.json`, is where the run folder records the initiative's number, and it is why repeating this command never files a second initiative: the ledger already shows the one it filed.

```bash
MANIFEST="${RUN_DIR}/initiative/.nxs-created.json"
INITIATIVE=$(node -p 'JSON.parse(require("node:fs").readFileSync(process.argv[1], "utf8")).initiative.number' "$MANIFEST")
INITIATIVE_URL=$(node -p 'JSON.parse(require("node:fs").readFileSync(process.argv[1], "utf8")).initiative.url' "$MANIFEST")
```

If the filer rejects the body as too long, render again with `--headroom <characters>` larger than before (the default is 8192), which can move the context to comments: keep the new `parts` and `where`, and repeat the filing.

If the filing is `⚠️ INCOMPLETE`, or the filer warned that the initiative's issue type was not found, stop and report the run incomplete. File no stub until the initiative exists and carries its marker.

**Then post the context parts, when there are any.** `render` (above) reported how many parts there are. With none, the context is already in the initiative body and there is nothing to post. Otherwise post every part and read it back before any stub is filed:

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

**After step 4, write the stub numbers and the initiative's number into the initiative.** The filer rewrites names only within one batch, and the initiative's batch finished before any stub existed, so this is the run's own single edit to the initiative's body. Read the body back from GitHub, name each stub by the `#<issue>` the stubs' ledger records for its `ref` with the command below, and change nothing inside the collapsed context block or the hidden context record, then write it back:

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

- **Blocked on me:** promote one stub with `/nxs.epic <issue-number>`. **In discovery mode**, also that `<DISCOVERY>` has been **consumed** and can now be removed, and that removing it is a plain commit the user makes. This command does not delete the folder.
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
    - Decompose into the **smallest set of independently deliverable user stories** (INVEST). There is no smallest number of stories: an intent that needs one story gets one story.
    - Take the story titles, sizes and order from the outline (Phase 2). **Each story is `S` or `M`**: **split any story that would exceed M** into ≤ M stories before finalizing. The story is the implementation unit, so an oversized story is split here, not filed. Record each story's `size`.
    - **Order the stories while you draft them** (nxs-razor §10). Write the epic's `## Implementation Order` block: one row per story, naming the stories it waits on by title, or `none`. Ordering is not assigned after approval: the gate shows the reviewer what each story waits on, and the closure check needs the graph before anything is filed. Generate both the rows and the necessity line below from the story headings; never re-type a title.
    - **Answer the necessity question** (nxs-razor §7): which of these stories does the smallest usable version of this capability need? Write the answer as the epic's `## Smallest Usable Version` line. It is scope reasoning a later reader consumes, so it is one of the few razor outputs that reaches the filed body. It is also **checked, not asserted** (nxs-razor §11): the set you name must be closed under the ordering block's blockers, so name a story's blockers alongside it or leave that story out.
    - For unclear aspects, make informed guesses from context and standards. Mark `[NEEDS CLARIFICATION: …]` only when the choice materially changes scope or UX and no reasonable default exists. **Max 3 markers.** Prioritize: scope > security/privacy > UX > technical.
3. For each story assign **`story_type`**:
    - `user`: acceptance criteria describe a behavioral outcome observable by an end-user.
    - `system`: acceptance criteria are a measurable technical assertion (metric, threshold, or pass/fail contract). Prose-only ACs ("implement caching") are not acceptable for a `system` story.
4. **Set the epic complexity** from the outline's rollup (Phase 2), and `complexity_drivers` to match. A draft whose stories end up differing from the outline is compared with it before the digest (Phase 5).
5. Write the epic document (structure below). Resolve any remaining clarifications with the user before finalizing (use the clarification format in the guidelines).

### The story count warning

When a story set holds more than eight stories, show this line wherever the lead next decides on that set, with `<N>` replaced by the count:

`⚠️ <N> stories: more than eight.`

- **The two places:** the right-size question (Phase 2) and the approval question (Phase 5). Show it at both.
- **What is counted:** at the right-size question, the stories counted on the outline. At the approval question, every drafted story, ticked or not.
- **Where it stands:** above the options or the checklist, and also in the question text, because text shown before a question is not always on screen when the lead answers.
- **Eight stories or fewer:** show no warning about the count.

The warning only informs. The count alone asks no question, and never merge or remove a story to reach eight.

## Phase 4 — Write the draft to the run folder (commit nothing)

The epic is drafted **only into `RUN_DIR`** (established in Phase 1), never under `docs/` (Planning invariants).

```bash
DRAFT_DIR="$RUN_DIR"
```

`DRAFT_DIR` is `RUN_DIR` itself, not a folder nested inside it: the whole run — the draft, its source text, its derived filing body and (on the decomposition path) its stub work items — sits beside itself in one place a reviewer can open.

**Store the assets intake result beside the draft** (when `--assets` was passed): write the JSON the intake step printed (with its `assets` list) verbatim to `${DRAFT_DIR}/assets.json`. A resumed run (Phase 0 step 1) recovers the asset state from it after a `revise`. It stays inside `RUN_DIR` like the draft: it is never copied into `epic.filing.md` and never reaches an issue. **Do not put the declared paths in the draft's frontmatter.**

**Materialize the run's source text first.** Before labelling anything, write, verbatim, into `${DRAFT_DIR}/source.md` the source text nxs-razor §2 names for this entry mode. When a plan is attached, write that text first, then the attached plan, verbatim, under a heading naming its file.

**In promotion mode under an initiative** (Phase 0's lookup found `context` or `body-only`), `source.md` is the stub body under the heading `## From stub #<n>: its issue body`, then the initiative's body and its planning context, each under a heading naming its origin, exactly as the lookup writes them. Write the stub body alone to `${DRAFT_DIR}/stub-source.md` too, for the reading list below:

```bash
nexus initiative-context lookup --issue <n> --out "${DRAFT_DIR}/initiative-context.md"
```

Append that file to `source.md` after the stub body. The only things that ever leave `RUN_DIR` are what Phase 6's filing command and the stubs path file, and the command refuses a body that still holds drafting-time content.

**Then label every story heading, every acceptance criterion, every assumption and every out-of-scope item** inline (nxs-razor §1): `[asked: "…"]` with a fragment quoted from `source.md`, or `[inferred]`.

**Refer to each asset by its local path, exactly as declared** (when `ASSETS` is set), as **`nxs-assets`** describes. Put the reference in the section it illustrates: a story's `### Story` section for that story's diagram, an epic-level section for an epic-level one. Write it as a Markdown image or link whose target is the declared path: `![the filing flow](assets/flow.png)`, `[the mockup](assets/mock.html)`.

`EPIC_SLUG` is the epic's kebab-case slug decided in Phase 3 (the same value written to the draft's `slug:` frontmatter). Write the epic to `${DRAFT_DIR}/epic.md`. This is the working draft the epic gate (Phase 4b) and the approval digest (Phase 5) read, and the source the filing command (Phase 6) files from. It is transient: after filing it can be discarded.

**In intent mode, leave `feature`, `feature_path` and `feature_issue` out of the draft's frontmatter.** Do the same when the source names no feature ("Resolve the feature"). The feature is not known yet. They are written after the feature question is answered at Phase 5, before the filing body is derived.

Write it **unwrapped**: one line per paragraph, per bullet, per table row. This draft is filed verbatim as the issue body, so a hard wrap here is a hard wrap the reader sees. See "Line breaks" under the epic document structure.

**Propose the reading list** (every entry mode, including a promoted backlog stub whenever it was filed). After the draft is written and before the epic gate, run the deterministic list builder. No model picks the pages.

```bash
nexus reading-list --draft "${DRAFT_DIR}/epic.md" --input "${DRAFT_DIR}/source.md"
```

**In promotion mode under an initiative, pass `--input "${DRAFT_DIR}/stub-source.md"` instead.** The reading list is built from the stub body and the draft, never from the initiative's context: the list is capped at seven pages, and a context covering the whole initiative would crowd out the pages this stub needs.

It writes the list into the draft itself. An empty store or no match leaves `concepts: []`; that is not an error. Never write page text onto the draft or any issue: the field holds page names only.

The feature nav index (`<feature-path>/README.md`) is **not** written here. It is written in Phase 6, after the epic issue exists, so its `## Epics` entry links directly to the issue.

## Phase 4b — Epic gate (nxs-epic-gate)

Before showing the approval digest, run the **`nxs-epic-gate`** agent against the just-written `${DRAFT_DIR}/epic.md` draft. It is the planning-consistency check the story issues are filed behind. It verifies acceptance-criteria quality by `story_type`, story well-formedness (S/M sizing, INVEST), and epic internal consistency (open `[NEEDS CLARIFICATION]` markers, no self-contradicting terms). It checks the epic alone; story↔design coverage needs the decision record and is `/nxs.decision-record`'s job, not this gate's.

```
Invoke: nxs-epic-gate
Input: ${DRAFT_DIR}/epic.md
Source text: ${DRAFT_DIR}/source.md
```

The gate runs the razor's checker (`nexus razor-check`) against that pair. It reports; it edits
nothing. **A blocking razor finding is a high finding: do not render the Phase 5
digest.** Fix `${DRAFT_DIR}/epic.md` (cut the item, restate the citation, add the story's stated
reason, or repair the ordering block or the necessity line) and re-run the gate until it is clean. A
blocked draft **never reaches the reviewer**.

On a closure finding (nxs-razor §11), either pull the blocker it names into the `## Smallest Usable Version` line or drop the story that needs it. That choice is yours and the lead's, not the checker's.

The gate's **mechanism observations** do not block (nxs-razor §6). Carry each into the Phase 5 digest verbatim, as an observation beside the story it belongs to, and let the reviewer decide.

Fold the findings into Phase 5:

Act on every finding as the report classes it:

- **No critical/high findings** → carry the gate result into the digest as a one-line "epic gate: no critical or high findings", plus the decision-required count when it is not zero, and continue.
- **Critical or high finding** → do **not** render the approval prompt. Surface the findings, fix `epic.md` in place (or resolve with the user where judgment is needed), then re-run the gate until it is clean. The gate is read-only; you apply the fixes.
- **Decision-required item** → take it to the **Phase 5 open-questions gate**.

## Phase 5 — Approval digest (MANDATORY STOP)

Present a **decision-grade digest** for approval: the read-surface, not the full file. The full `epic.md` stays at `${DRAFT_DIR}/epic.md` as drill-down — **report that path** immediately above the digest, so the reviewer can open the full stories in the checkout before deciding rather than trusting the condensation. This is the human checkpoint. A reviewer approves the epic *and* its story breakdown here, in one screen, instead of glossing a long document.

### The draft against the outline

Each time the digest is about to be shown, also on a resumed draft, compare the drafted stories with the outline in `${DRAFT_DIR}/outline.md`. When they differ in number, size or dependencies, run the rollup (Phase 2) on the drafted stories, and set the draft's `complexity` and `complexity_drivers` from it. When the result is higher than the outline's, the digest carries the growth notice, which gives the higher size and what raised it:

`⚠️ Larger than sized: the outline rolled up to <size>, the drafted stories roll up to <higher size>, because <what raised it>.`

The notice is never written into the epic, and it asks no question: the lead can revise at the digest. A run folder with no outline, left by an earlier version of this stage, gives no notice. Once a selection was applied, the complexity follows the filed set, as "Applying the approved set" says.

**The size banner** stands in the epic only when the lead went on past the right-size question, which is so when the outline's rollup is above M. It follows the draft's complexity. At L, it is the utilization-risk banner. At XL or XXL, it is the scope warning. At M or smaller, there is no banner. It names the size of the stories that are filed and never says that the epic grew. A draft with no outline keeps a banner only if it already holds one, re-derived the same way.

**Open questions gate (MANDATORY STOP).** If `## Open Questions` carries any `[NEEDS CLARIFICATION]` items, or the epic gate reports a decision-required item, issue creation is **blocked**. Present each item using the clarification format (Guidelines), then ask via **`AskUserQuestion`** (per the interaction convention) how to unblock:

| Option | Action |
|--------|--------|
| **answer** (recommended) | Resolve the questions now: apply the answers to `epic.md`, remove the `[NEEDS CLARIFICATION]` markers, then continue with `## Open Questions` empty. |
| **proceed** | File the issues anyway **with the open questions embedded**: the `[NEEDS CLARIFICATION]` items stay in `epic.md`'s `## Open Questions` and are carried verbatim into the epic issue body as an explicit unresolved-caveats section. |

Only one of these two selections unblocks the gate. **Do NOT render the approval prompt or create any issue while a `[NEEDS CLARIFICATION]` marker remains AND the user has not explicitly chosen `proceed`.**

- **answer** → apply the answers, remove every marker (loop until `## Open Questions` is empty), then render the digest below.
- **proceed** → keep the markers in place and render the digest below, with the `## Open Questions` items surfaced in the digest (see the digest template) so the reviewer approves the epic *knowing* it ships with unresolved questions.

The unblocking choice offers exactly the options **answer** and **proceed**. A question's own answers are never among them. The lead settles each question once in a session, whichever report names it. A question the lead chose to proceed with is not asked again, also when the epic gate reports it after the approval.

Then render the digest:

```markdown
# Feature: <Feature Name>   <!-- when the feature question is asked below: the feature the run proposes, marked "(proposed)"; the lead answers it in the question below -->

<the one-line capability statement recorded when the feature was resolved (the README is not written yet)>

<when the feature issue lookup printed a non-empty `line`, that line, verbatim>

# Proposal

## <Epic Title>   ·   complexity: <S|M|L|XL>

<the story count warning (Phase 3), when the draft holds more than eight stories>

<the growth notice ("The draft against the outline"), when the drafted stories roll up higher than the outline>

<when ASSETS is set — the store line, which nxs-assets requires here:>
**Assets:** <n> file(s) → `<ASSET_STORE>` (<public | private>) — <file names, comma-separated>
<when one is an HTML page, one of:>
HTML pages open through `<ASSET_RENDERER>`.
HTML pages are linked as source, because no `asset-renderer` is configured.
<when ASSET_VISIBILITY is public and the issues repository is private (`nexus config resolve
issues-repo`, or the current repository when it resolves to nothing):>
⚠️ The store is public and the issues repository is private: these files will be world-readable while the issues are not.
<when ASSET_VISIBILITY is private and the issues repository is public:>
Note: the store is private, so a reader outside the team sees a broken image where a member sees the diagram.

<everything in epic.md between the H1 title and `## User Stories` — Description, Success Metrics,
Personas — verbatim (condense only obvious redundancy).>

<if the user chose **proceed** at the open-questions gate, render the remaining `[NEEDS
CLARIFICATION]` items here under a `### ⚠️ Unresolved questions (shipping anyway)` callout, so the
approval is made with them in view. If they chose **answer**, `## Open Questions` is empty and this
is omitted.>
```

**The stories and the boundaries are not rendered here.** They are the checklist below, which is the
one place the reviewer reads them.

**Then render the checklist** (nxs-razor §8), directly under the digest and before the choice.

**Take the lines, their ticks and their numbering from the checker, not by hand:**

```bash
nexus razor-offer --draft "${DRAFT_DIR}/epic.md"
```

Each line carries its tick, its number, its blockers and its provenance.
**Transcribe it; derive nothing.**

**Render it inside a fenced code block**, under this heading, with the checker's lines pasted between
the fences byte for byte — its group headings, its indentation, its ticks and its numbers. Do **not**
render the checklist as live markdown.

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

To flip lines, type `approve` and their numbers, such as `approve 2,4`. `approve` alone takes it as ticked.
````

Once a selection was applied to the draft, leave that last line out: the gate takes no more numbers ("Applying the approved set").

**The reading list is the last group of the same checklist.** `nexus razor-offer` appends it, numbered on from the boundaries: each proposed page ticked with the reason it was proposed (the phrase it matched, or the page it neighbours) and each page that qualified beyond the cap unticked. Transcribe it with the rest. The cap of seven holds for the reviewer: a selection that leaves more than seven pages ticked is refused, and the reviewer returns to the choice. Adding a page that was not offered takes a revise, by editing `concepts:` in the draft.

**On a resumed draft**, match the offered reading list to the draft before rendering, so the checklist shows its `concepts:`, hand edits included: run `nexus reading-list --draft "${DRAFT_DIR}/epic.md" --input "${DRAFT_DIR}/source.md"` (`stub-source.md` where Phase 4 used it). When `concepts:` is empty, remove `${DRAFT_DIR}/reading-list.json` instead.

**Keep the ticks in the text.** Do **not** render this as `AskUserQuestion` checkboxes. The question
below carries only the two actions.

**What a tick governs, and why each kind is listed the way it is, is nxs-razor §8.** It decides which
lines the checker emits; read §8 rather than re-deriving it here.

If the gate reported a mechanism observation, show it beside its story here. It is not a tick and not
a flip; it is a thing to look at.

Then ask for the decision via **`AskUserQuestion`** (per the interaction convention). Do not emit a
free-text prompt line. Because mid-turn markdown is not guaranteed to reach the reviewer's screen,
**carry the ticked set into the question itself** — name the ticked stories and the counts in the
question text, so the choice is readable from the dialog alone. Put the story count warning (Phase 3) in the question text too, when it applies. Two options, each shown as its
label and its effect:

- "**approve** — file it as ticked. To flip lines, type `approve 2,4`." As ticked, it files the smallest usable version, every model-added criterion on it, and every boundary, and adds no story. Once a selection was applied, the description is "file it" with no typed form.
- "**revise** — create no issue and end with the report." Edit the `${DRAFT_DIR}/epic.md` draft, then re-run with `/nxs.epic --resume`.

This one `approve` option is both approvals of nxs-razor §8: the plain one, and the one that names a selection.

**The feature question is asked in the same `AskUserQuestion` call**, as its second question, built as "Resolve the feature" step 4 describes. One stop carries both answers, so the lead is never stopped earlier just to name the feature. Ask it in intent mode and, where features are issues, for a promoted stub or a discovery that names no feature ("A source that names no feature" under "Resolve the feature"). When the promoted stub or the discovery names a feature, ask no second question. On a `revise`, discard the feature answer; the resumed run asks again. On an approval, whenever the question was asked, write `feature` and `feature_path` into `${DRAFT_DIR}/epic.md`'s frontmatter and run the feature issue lookup, before the approved set is applied. If the lookup stops the run, file nothing and report its `line`.

**Do NOT create any issue without an explicit approval** (an `AskUserQuestion` selection of `approve`, or a typed answer that the table below takes as an approval). The assets lines are part of what is approved.

**Reading the approval answer.** Read a typed ("Other") answer by this table. Do not correct it, complete it or take numbers out of other words.

| The lead's answer | Result |
|---|---|
| Chooses or types `approve` | Phase 6, with no numbers: the set is filed as ticked. Choosing the option passes no text on, also when its label was marked as recommended. |
| Types `approve 2,4`, and no selection was applied yet | Phase 6. What follows `approve` goes to the filing command's `--select`, unchanged. Ask no further question before filing. |
| Types `approve` and anything that is no line number, and no selection was applied yet | What follows `approve` goes to the command the same way. The command refuses it, so **file nothing**. The stage names the part it could not read and asks again ("A refused selection"). |
| Types `approve` and anything more, after a selection was applied | Pass nothing on and **file nothing**. The stage names what it did not take, says that a selection was already applied, and asks again with plain `approve` or `revise`. |
| Other words that clearly mean approve and add nothing | Phase 6, with no numbers: filed as ticked. |
| Numbers alone, or anything else that is not `revise` | Not an approval. The stage says which answers it takes now and asks again. |
| `revise` | Phase 7: **file nothing** and end with its completion report. |

**An empty selection is identical to a plain approval**: the ticked set, no re-render and no second confirmation.

- `revise` → Phase 7. **File nothing.** This holds on a resumed draft too: a `revise` always ends with the completion report. Leave `RUN_DIR` intact for editing; **report `${DRAFT_DIR}/epic.md`'s path again** as the file to edit and the one `/nxs.epic --resume` reads. Leave `${DRAFT_DIR}/assets.json` beside the draft: the resumed run recovers the declared assets from it.

**Scope the reviewer does not take** is treated as nxs-razor §8 states. Discard a model-added story left unticked: no issue, no note. The filing command files every **asked-for** story left unticked in one epic stub, whether it arrived unticked or the reviewer unticked it out of the smallest usable version.

### Applying the approved set (before any issue is created)

The **filed set** is the ticked set with the reviewer's numbers flipped. `nexus epic-file` applies them: Phase 6 hands it the numbers as typed. The stage edits no draft to apply a selection. It deletes no story, criterion or boundary, and it rewrites no line of the draft that the command derives. Nothing is added or removed after something is filed.

**A refused selection** returns to the approval choice. Name the refused numbers and the reason, as the result gives them, and both stories of a set that is not closed. Nothing was applied, so show the same checklist again and take a whole new selection. Create no issue and add no story: **nothing is re-parented on their behalf** (nxs-razor §11).

**An applied selection** is never followed by new numbers, because the lines are numbered afresh. From then on, and on a resumed draft whose `${DRAFT_DIR}/epic-filing.json` holds a `selection`, offer only `approve` and `revise`, with no typed form.

1. **Re-derive what the story set determined: one step, in one place.** Run it whenever the filed story set **differs from the drafted one, in either direction**.

    - the epic `complexity` rollup, re-derived **from the filed story set** by the rollup rule (Phase 2), never from the draft as it was first written. How far cross-story integration raises it is your judgment, stated in `complexity_drivers`;
    - the **needs-design** label that the filing command sets from that new value: M or larger carries it, S does not. A change that drops the epic below the threshold must drop the label, and **additions that carry the epic past it must gain the label**;
    - any utilization-risk or scope banner in the epic body quoting the pre-change assessment, **re-derived, or removed**, by the banner rule of "The draft against the outline", so any warning the epic still carries **describes the story set that was actually filed**.

2. **Re-run the gate** (Phase 4b) on the edited draft, then continue in Phase 6.

## Phase 6 — File the epic and story issues (on approve)

`nexus epic-file` files the approved draft: the feature issue when one is owed, the epic (in promotion mode, the stub's own issue), the assets, the stories, the decisions comment, the feature's navigation and the deferral stub. The stage supplies what takes judgment and calls the command twice. It creates, edits, comments on or closes no issue by any other means, and never writes the command's filing record, `${DRAFT_DIR}/epic-filing.json`.

The command derives the filing body from the labelled draft (nxs-razor §4). It derives the story sequence from the draft's `## Implementation Order` block. The ordering block dies here (nxs-razor §10). Where the feature listing answered anything but `"off"`, it writes no feature folder, no feature README and no features index row.

**Assets (when `ASSETS` is set).** The draft keeps each declared path. The filing call publishes each named asset before it creates the first issue and files every body with its pinned references, as **`nxs-assets`** describes.

1. **Write the caller's file**, `${DRAFT_DIR}/epic-file.inputs.json`:

    ```json
    {
        "labels": { "<Story Title>": ["<label>"] },
        "statement": "<the feature's one line>",
        "decisions": "<the decisions comment>",
        "stub": { "line": "<what the deferred stories leave unbuilt>", "estimate": "S" }
    }
    ```

    - `labels`: for each filed story, only the applicable labels from `.nexus/config/issue-labels.yaml`.
    - `statement`: the one-line capability statement, when the feature is new.
    - `decisions`: discovery mode only. The resolved decisions in the full gist form and shape of Phase 2b step 5, heading first and the `<!-- nexus:discovery-gists -->` marker last. Name the discovery folder nowhere in it.
    - `stub`: leave the key out until the result asks for it. The line is one line, and the estimate is S or M.

    No value except `decisions` takes any part of `source.md` that the approved draft does not say.

2. **Make the checking call**, always. It applies the selection, checks everything and writes nothing to GitHub:

    ```bash
    nexus epic-file --draft "${DRAFT_DIR}/epic.md" --stop-before-filing \
        [--select '<what followed approve>'] [--promote <PROMOTE>]
    ```

    Pass `--select` with what the lead typed after `approve`, unchanged, in single quotes so that the shell expands nothing in it, and with each `'` in it written as `'\''`. Pass it until a result holds a `selection`, and never after. Leave it out when nothing followed `approve`.

3. **Act on its JSON result**, and repeat the checking call after each change until it holds no refusal and nothing to supply.

    - A refusal that names `numbers`, or that says the typed text "is no line number of the checklist", on a result whose `selection` is null, is a refused selection instead: handle it as "Applying the approved set" says.
    - `refusals`: mend what changes no approved text, such as a label. Otherwise **file nothing** and report each reason.
    - A refusal because epics and stories go to different repositories (#1394): report both repositories and #1394, **file nothing** and keep the run folder.
    - `toSupply`: supply each value in the caller's file or the draft's frontmatter. A complexity to derive again is step 1 of "Applying the approved set".
    - `filedSet`: when it is not exactly the stories the lead approved, their numbers flipped, **file nothing** and say so, naming both sets.
    - When the result names left-out stories in `leftOut`, or the lead typed numbers, run steps 1 and 2 of "Applying the approved set". On a gate finding that needs a change to a line the lead approved, **file nothing** and return to the approval choice.

4. **Read the epic title, the complexity and each story's `story_type` from the draft.** A complete filing removes the run folder.

5. **Make the filing call**, only on the approval the lead gave (Planning invariants). In a finished run, the answer `finish` stands for it:

    ```bash
    nexus epic-file --draft "${DRAFT_DIR}/epic.md"
    ```

    It prints one JSON result, which Phase 7 reports. On an incomplete one, create no issue by hand. Once the cause is fixed, repeat the same call: it files only what is missing.

## Phase 7 — Report completion

Report in the run-discipline skill's layout. Take every issue, the sequence and each asset from the command's result, exactly as it gives them. Take the feature, title, complexity and story types from the draft, as read before the filing call.

**On a `revise`, report only this.** Blocked on me: the draft's path to edit, and `/nxs.epic --resume`. Changed: that the draft was kept and no issues were created, and, when `--plan` was passed, that the plan was kept nowhere. Found: the draft's title, complexity and story count.

- **Blocked on me:**
    - **When `completion` is `incomplete`:** that the filing is incomplete, each `remaining` step, each reason the result gives, and that the run folder is kept, and that repeating the Phase 6 filing call, or `finish` in a new session, finishes it.
    - Each of the result's `warnings` that states a problem or something for the lead to do, such as saved github config to review and commit. Leave out the progress lines.
    - **In discovery mode**: that the discovery folder has been **consumed** and can be removed, and that removing it is a plain commit the user makes. This command does not delete it. Name it in the report only, never in an issue body or comment.
    - Last, on a complete filing: `/nxs.decision-record <epic-issue-#>` as the next step, to produce the decision record for this epic (it resolves the epic from its issue number). When nothing above applies, this is the one line, opening with "Nothing.".
- **Changed:**
    - The `epic` issue, the `stories` issue numbers, and the implementation sequence as a table of issue numbers from the result's `sequence`.
    - **When finishing a run**: for each issue, whether this session filed it (`created` is `this-call`) or an earlier one filed it (`earlier`).
    - **In promotion mode**: that epic issue `#<n>` is the same issue the stub was filed under. No second issue was created, and the unplanned label was removed.
    - **The deferral stub**: the number in `deferralStub` and the left-out stories it carries. If none was filed, say why, from `noStub`, or that every asked-for story was ticked.
    - **An attached plan**, when `--plan` was passed: that it was kept nowhere, because a single epic files no initiative.
    - **Assets**, when `--assets` was passed: each published file with its pinned reference and the issue it landed in; any declared file that no body mentioned and so was **not** published; or, when the repository declares no store, that assets were unsupported and the issues were filed without them. Each file comes from the result's `assets`.
    - **Nothing committed to `.nexus/queue/`**: the epic lives on GitHub issues, and the queue entry is created at close. On a complete filing the command removed `RUN_DIR`. In discovery mode, a consumed discovery folder is left exactly as it was found.
- **Found:**
    - Feature name and folder.
    - Epic title, complexity rating, and story count (with `story_type` breakdown).

---

## Epic document structure

### Line breaks — write every body unwrapped

**One line per paragraph, per bullet, per table row.** Put a newline only where a blank line or a new list item is intended; never hard-wrap prose at a fixed column. A GitHub issue body reflows to the reader's pane, so a newline mid-sentence is a break the reader actually sees. It renders as a ragged column in a wide pane and throws away the width the pane offered.

This rule applies to **every** body this command writes: the epic (below), with the story bodies the filing command copies out of it, and the stub bodies (Phase 2b step 2). It is independent of how *this* file is wrapped. That wrapping is an authoring convention for a repo `.md`, not the shape of the artifact being produced. The wrapping of the `<…>` guidance in the templates below is likewise not a model for the prose that replaces it.

```markdown
---
feature: "<Feature Name>"
feature_issue: "#<FEATURE_ISSUE>"   # only when the run has a FEATURE_ISSUE ("Naming the feature issue"); omit otherwise
feature_path: <feature-path>   # the ACTUAL resolved container from "Resolve the feature"; when the feature question is asked, written only after its Phase 5 answer — e.g. `docs/features/onboarding` in single-repo, `features/onboarding` on a repo-root hub. Never a fixed `docs/…` literal.
epic: "<Epic Title>"
slug: <epic-slug>
created: <YYYY-MM-DD>
type: enhancement
complexity: <S|M|L|XL>   # rollup of story sizes + count + cross-story integration
complexity_drivers: [<driver>, <driver>]
concepts: []          # reading list: concept page names later stages read; filled by `nexus reading-list`, at most 7
link:                 # GitHub epic issue, set by the filing command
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

<the stories the smallest usable version of this capability needs, named by title, and nothing else — the necessity answer (nxs-razor §7).>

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

Rules on this shape:

- Add no timeline table, complexity appendix, glossary or Business Value section.
- **The story headings, the sequence table, `link` and `record` all stay bare in every materialized epic, in a workspace or not.** A stage copying one of these numbers onto a different surface qualifies it *there*, per the **`nxs-issue-reference`** skill, never inside `epic.md` itself.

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
