---
name: nxs.setup
description: One-time project bootstrap. Auto-detects the stack, generates system docs/standards, scaffolds the Nexus surfaces, then runs an interactive interview (via the nxs-setup skill) to build the product context.
category: setup
tools: Read, Write, Edit, Glob, Grep, Bash, WebSearch, Skill
model: inherit
---

You are bootstrapping a project for the Nexus pipeline. This is a single guided setup that does two things: it auto-detects the technical context (stack, standards, scaffolding) and it interactively builds the product context.

**Finish line:** the stack docs, standards, Nexus surfaces and product context are written, `CLAUDE.md` links to them, and the Phase 7 summary is printed. **Gates:** the missing-`CLAUDE.md` check's proceed-or-stop question (Phase 1), the stack confirmation batch when detection is ambiguous (Phase 2), and the product-context interview's questions and its review gate (Phase 5).

Load the **`nxs-run-discipline`** skill before anything else. It governs how this stage runs between the gates named here.

**Division of labor:** you orchestrate every phase below. The product-context interview itself is owned by the `nxs-setup` skill — you invoke it in Phase 5, you do not re-implement it here. The **structural** half of setup is not yours at all: the portable `nexus` CLI owns component installation (`nexus install`, once per account) and workspace declaration (`nexus workspace init` / `add-repo`); this command owns only the per-repo **judgment** artifacts — stack docs, standards, product context.

**Interaction rule:** the technical phases (0–4, 6) are auto-detected. Only ask the user something when detection is genuinely ambiguous, and batch those into a single question set. The heavy back-and-forth lives in the product-context interview (Phase 5), run by the skill.

Run the phases in order.

## Phase 0: Workspace role detection

Detect this repo's workspace role **through the resolver** — never by asking the user:

1. Run the workspace status read-out (the sole observable surface over the workspace resolver):

    ```bash
    nexus workspace status
    ```

    Then obtain the **resolved docs root** — the value every scaffold path below prefixes — from the
    single-value read-out:

    ```bash
    nexus workspace docs-root
    ```

    - Capture the one printed line as **`<docs-root>`**: `docs` for a single-repo project or a member,
      `.` for a hub whose docs root is the repo root, or the hub's configured override.
    - **On a non-zero exit** it printed a resolver diagnostic to stderr. **Stop and report it.** Never
      fall back to a literal `docs/` — a resolution failure is not "single-repo".
    - **Empty-prefix rule:** when `<docs-root>` is `.`, a taxonomy path hangs directly off the repo
      root (`system/stack.md`); otherwise prefix it (`<docs-root>/system/stack.md`). Never a
      `./`-prefixed path or a `.`-named segment. Reuse `<docs-root>` for Phases 3–7 below.

2. Branch on the result and continue with the phases below in every case:
    - **Hub** (the checkout declares the workspace manifest) or **member** (it carries a hub
      pointer): note the role for context in the generated docs; the workspace structure
      already exists and is not revisited here.
    - **Single-repo mode** (neither artifact): proceed unchanged.

**Structural rules (binding, in every mode):**

- Issue **no** hub/member placement prompt. Placement is decided once, by the human, through
  `nexus workspace init` — never re-litigated here.
- Create or modify **no** manifest or pointer file (`.nexus/config/workspace.yml`,
  `.nexus/config/hub.yml`) in any phase. Workspace artifacts appear only through
  `nexus workspace init` / `nexus workspace add-repo`.
- Do not install or refresh components. They live once per account at the Claude configuration
  directory, placed there by `nexus install` — not in this repository. If they are missing, tell
  the user to run `nexus install` and continue with the judgment phases.

## Phase 1: Prerequisites check

1. Check whether `CLAUDE.md` exists in the project root.
2. If it does not, ask once:

    > "This project has no CLAUDE.md. I recommend running `/init` first to generate baseline documentation. Proceed anyway, or stop so you can run `/init`? (proceed / stop)"

3. If the user stops, end here. Otherwise continue.
4. **Look up the standards template** in the installed release, before anything is written.
   Phase 3 reads it from the location printed here:

    ```bash
    STANDARD_TEMPLATE="$(nexus template-path standard.template.md)"
    ```

    The release answers with its own copy, so this repository needs no template files, and setup
    creates none. If the lookup exits non-zero or prints nothing, stop, report the lookup's message,
    and write nothing. Printing nothing means the `nexus` on the path predates the template lookup;
    the remedy is to upgrade the release, or for a maintainer to rebuild it. A failed lookup means
    the executable or the install location is broken, and every later phase calls the same
    executable.

## Phase 2: Stack detection

Identify the following stack attributes, without asking unless ambiguous:

1. **Project type**: monorepo, single app, library, API, full-stack
2. **Languages**: TypeScript, JavaScript, Python, Rust, Go, Java, C#, etc.
3. **Frameworks**: React, Vue, Fastify, Express, Django, Spring, etc.
4. **Database**: PostgreSQL, MySQL, MongoDB, SQLite, etc.
5. **Testing**: Vitest, Jest, pytest, JUnit, etc.
6. **Build tools**: Vite, Webpack, Nx, Gradle, Maven, etc.

### 2.1 Infer from CLAUDE.md first

If `CLAUDE.md` exists (checked in Phase 1), read it and infer as many of the six attributes above as it states or clearly implies. `CLAUDE.md` is authoritative for what it declares — take those values as given, do not re-derive them from the codebase.

Track which attributes remain **unresolved** after this pass (not mentioned, or too vague to pin down a concrete value).

### 2.2 Analyze the codebase for the gaps only

Run codebase analysis **only for the attributes left unresolved** in 2.1. Do not re-analyze anything CLAUDE.md already settled. If CLAUDE.md resolved all six, skip codebase analysis entirely.

For the unresolved attributes, read configuration files to drive detection:

- `package.json`, `tsconfig.json`, `nx.json`, `turbo.json`
- `pyproject.toml`, `setup.py`, `requirements.txt`
- `Cargo.toml`, `go.mod`, `pom.xml`, `build.gradle`
- `Dockerfile`, `docker-compose.yml`
- CI/CD configs (`.github/workflows/`, `Jenkinsfile`, etc.)

**Confirm-only.** If something material cannot be determined from the codebase (e.g. database system, auth mechanism, deployment target), ask **up to 5 questions in a single batch** — never one-at-a-time, never for things you can already detect:

> **I need a few confirmations to document the stack accurately:**
>
> 1. [Only genuinely ambiguous item]
> 2. ...
>
> Answer each; skip any that don't apply.

## Phase 3: Generate system documentation

Create (under the resolved docs root — the tree below hangs off `<docs-root>`; on a repo-root hub
that is the repo root, so `system/stack.md`, not `docs/system/stack.md`):

```
<docs-root>/
└── system/
    ├── stack.md            # Technology stack overview
    └── standards/
        └── *.md            # Project-specific standards (by judgment)
```

**Generate only the files listed above** — no `README.md` or index file at `<docs-root>/system/`. Nothing in the pipeline reads one.

### 3.1 `<docs-root>/system/stack.md`

Document the complete technology stack. Include only sections that apply:

```markdown
---
stack: Primary Technology Stack
version: 1.0.0
last_updated: [DATE]
---

# Technology Stack

## Frontend

- **Framework**: [e.g., React 18.x]
- **Language**: [e.g., TypeScript 5.x]
- **State Management**: [if applicable]
- **Styling**: [e.g., Tailwind CSS]
- **Build Tool**: [e.g., Vite]

## Backend

- **Framework**: [e.g., Fastify 4.x]
- **Language**: [e.g., TypeScript 5.x]
- **Authentication**: [e.g., JWT, OAuth]

## Database

- **Primary**: [e.g., PostgreSQL 16]

## Infrastructure

- **Hosting**: [e.g., AWS, Vercel]
- **CI/CD**: [e.g., GitHub Actions]

## Development

- **Package Manager**: [e.g., pnpm]
- **Code Quality**: [e.g., ESLint, Prettier]
- **Testing**: [e.g., Vitest, Playwright]
```

### 3.2 Standards files

**Governing principle: a standard is a ledger of decisions, not a catalog of patterns.**

The code is ground truth and self-updating. A coding agent re-reads these files on _every_ `/nxs.decision-record` invocation, so each line is a recurring context cost. Only write what an agent **cannot recover by reading the code itself**.

**The test for every line you write:** could the agent learn this by looking at a neighboring source file? If yes, **cut it** — it is a copy that pays tokens forever and drifts silently. If no, it belongs here.

**Document (not recoverable from code):**

- **Canonical choice among alternatives** — when the codebase shows several patterns, which one wins and which is deprecated (e.g. "use Result types; the `try/catch` in `legacy/` is being migrated off"). Code shows the options and gives no signal which to follow.
- **Prohibitions** — "never do X". Absence is invisible in code.
- **Cross-cutting NFR budgets** — e.g. a global "page load < 2s". These live nowhere in source.
- **Security and authorization rules** that constrain how code must be written.

**Do NOT document:**

- Patterns an agent reads for free from one existing file (test framework, file naming, where tests live, formatting).
- Generic best practices not specific to a decision made on this project.
- Aspirational standards, or patterns that don't exist here.

**Format — pointer, not paste.** A standard entry is: the decision + its constraint/rationale + a **path** to the exemplar in code (`src/foo/bar.ts`). Do **not** paste code blocks that already exist in the repo — the path is stable and the paste drifts.

**Default to one `standards.md`** with short normative sections. Split into separate files only when a section grows large, or when it is loaded independently by work-type (the dev agent loads `unit-testing.md` always, `api-testing.md` for API work). Do not pre-generate files for capabilities that don't exist yet (no `auth.md` until there is auth work and a command path that loads it).

Use the standards template at the location Phase 1 looked up (`$STANDARD_TEMPLATE`) for structural guidance; adapt it toward decisions-and-constraints, not pattern description.

## Phase 4: Scaffold the Nexus surfaces

1. **`.nexus/config/issue-labels.yaml`** — seed it with this project's label set. Setup is the seeder for project-generated config.
2. **`.nexus/config/settings.yml` — seed the `github:` publishing block**. Setup is the
   **producer** of this block: it detects classification and project **now, while you are present to
   confirm ambiguous choices**. Detect, then write the block **surgically** — the write is add-only, so the existing
   `cross-ref:` block, comments, and any key already declared are preserved untouched:
    1. **Classification.** Run the probe (it never crashes — it degrades):
        ```bash
        nexus config detect-classification
        ```
        It prints `types` (the repo/org exposes issue-types), `labels` (it does not), or
        `unavailable` (gh could not be reached).
    2. **Project.** When classification is **not** `unavailable`, list the repo owner's Project V2s:
        ```bash
        gh project list --owner "$(gh repo view --json owner --jq .owner.login)" --format json
        ```
        - **exactly one** candidate → use it as `<owner>/<number>`.
        - **more than one** (ambiguous) → **ask the human** which project — or `none` — before writing.
        - **none**, or the `project` scope is missing / the call fails → use `none`.
    3. **gh unavailable (safe fallback).** If `detect-classification` printed `unavailable`, do **not**
       probe further: seed the safe defaults `classification: labels` and `project: none`, and record
       the fallback with `--comment` so the reason is visible for later review.
    4. **Write** the resolved values (do **not** seed `issues-repo` — an absent target means "the
       current repo" and is never pinned):
        ```bash
        nexus config write-github \
          --classification <types|labels> --project <none|auto|owner/number> \
          # only on the gh-unavailable path:
          # --comment "seeded by /nxs.setup — gh unavailable; safe defaults, review when online"
        ```
       The write is **uncommitted** — surface it in the Phase 7 summary as a config seed the user
       reviews and commits (see Phase 7). In a multi-repo workspace the hub layer — the hub's own
       `settings.yml` github block, then the hub manifest's `github:` defaults — already supplies
       keys to every member. `write-github` leaves any key the hub supplies unset, and reports it
       as `Left unset, supplied by the hub: …`; do not write such a key by hand, because a copy
       in the member hides every later change on the hub. In a member, run the probes only for
       keys `nexus config resolve <key>` still resolves to nothing.
3. **`.nexus/queue/`** — this surface is **committed, not gitignored**. Do **not** add a `.nexus/` ignore rule for it.
4. **`.nexus/discovery/`** — the pre-epic discovery store (`/nxs.discover`), also **committed, not gitignored**. It is deliberately a sibling of the queue rather than a folder inside it: the queue holds only closed, drainable entries, and a discovery is never closed and never drained. Do not create it at setup — `/nxs.discover` creates it on first use — and do not add an ignore rule for it.
5. **`.nexus/tmp/` is gitignored.** `/nxs.epic` drafts a planning run's scratch under `.nexus/tmp/planning/`, and the resolver materializes epics under `.nexus/tmp/epic-<n>/`
   — both assume the tree already excludes `.nexus/tmp/` from version control. Making that true is
   this stage's job, done once, rather than a check every planning run repeats: if `.gitignore` has
   no `.nexus/tmp/` line (exact match, any leading `/`), append one. Idempotent — do nothing when
   the line is already present.
   In the same way, if `.gitignore` has no `.nexus/config/*.local.yml` line, append one. Those
   files are each engineer's own overrides of `hub.yml`, `workspace.yml` and `settings.yml` (such as
   where the hub is checked out) and are never committed.
6. **Decision scratch is committed under `.nexus/queue/`, not gitignored.** Do **not** add a
   committed-path ignore for `.nexus/queue/**` — the whole point is that the per-user decision
   scratch (`.nexus/queue/epic-<epic-issue-number>/<username>/`) rides ordinary commits. Keep any pre-existing
   `.nexus/plans/` line as **retired** (it covers residual local scratch during migration);
   un-ignoring it would surface every engineer's stale local scratch as untracked noise. Do not
   seed a plan-capture hook or any opt-in registration — the agent writes the scratch directly,
   resolving the epic folder via `gh` (a bash `ExitPlanMode` hook cannot).

## Phase 5: Build the product context (interactive)

Invoke the **`nxs-setup` skill** to run the interactive product-context interview, **telling it the
resolved target path**: it writes the product context to `<docs-root>/product/context.md`. The skill
asks at most 5 strategic questions one at a time, infers the rest with PM expertise, and writes that file.

Personas live canonically in `<docs-root>/product/context.md` — later epics reference them rather than re-tabulating.

## Phase 6: Refactor CLAUDE.md

After the docs exist:

1. **Identify content to move** — detailed sections now better covered by standards files.
2. **Replace with links** — add a "Technical Patterns and Standards" section linking to `<docs-root>/system/`.
3. **Keep in CLAUDE.md** — project description, development commands, high-level architecture overview, import-path mappings, environment setup, recent changes.
4. **Add the decision-stub rule** — a short section instructing the coding agent:

    > **In-flight decision stubs.** When you make a non-obvious implementation choice — you
    > picked between viable approaches — append a stub to your per-user scratch inside the
    > epic's queue entry, at the moment of choosing, not later:
    >
    >     .nexus/queue/epic-<epic-issue-number>/<your-username>/decisions-<branch>.md
    >
    > - `<epic-issue-number>` — the GitHub issue number of the epic your story belongs to.
    > - `<your-username>` — your GitHub login (`gh api user --jq .login`; fall back to a slug of
    >   `git config user.name`).
    > - `<branch>` — current branch with `/` → `-`. Append-only; one file per branch.
    >
    >     ## <date> — <short decision title>
    >     - **Choice:** <what was chosen>
    >     - **Why:** <one sentence>
    >     - **Refuted alternative:** <the viable option not taken, or "none">
    >
    > **Resolving `<epic-issue-number>`** (do this silently — a stub in the wrong folder is worse
    > than none): find your story issue (the number in the branch name, or the issue the open PR
    > closes), `gh` its **parent epic issue**, and take that number; else **write nothing**.
    > Resolution is issue-only — never look for a queue entry, an `epic.md`, or a matching directory
    > name: the entry is born at close, at this same `epic-<epic-issue-number>` directory.
    >
    > This scratch is committed — ordinary commits carry it through the PR. It is a pre-checkpoint
    > hint the lead-run stages (hld, analyze, close) mine and verify against the diff, never
    > load-bearing; the distiller deletes the whole entry post-merge, so never link these paths.
    > Working notes go beside it as `notes-<branch>.md`. Obvious choices get no stub.

## Phase 7: Summary

Output a completion summary in the run-discipline skill's layout:

```markdown
## Project setup complete ✓

### Blocked on me

- Review `.nexus/config/settings.yml` (the seeded `github:` publishing block) and commit it. If the gh-unavailable fallback ran, re-check its safe defaults when online.
- Review the generated docs for accuracy, add project-specific details as needed, and commit the changes.
- Then start your first epic with `/nxs.epic`.

### Changed

#### Created

- `<docs-root>/system/stack.md` — technology stack
- `<docs-root>/system/standards/[file].md` — [brief description]
- `<docs-root>/product/context.md` — product context (interactive)
- `.nexus/config/issue-labels.yaml` — task label set
- `.nexus/config/settings.yml` — seeded the `github:` publishing block (`classification: <mode>`, `project: <target>`)
- `.gitignore` — `.nexus/tmp/` and `.nexus/config/*.local.yml` added if missing; any pre-existing `.nexus/plans/` line kept as retired (decision scratch stays committed under `.nexus/queue/`)

#### Updated

- `CLAUDE.md` — refactored to link to system docs

### Found

- Stack: <project type, languages, frameworks, database, testing, build tools, in one line>
- Unresolved: <any stack attribute Phase 2 could not pin down, so `stack.md` leaves it out — or "none">
```

## Quality requirements

- **No placeholder content** — only document patterns that actually exist.
- **Real code examples** — extract from actual source files, with paths.
- **Valid links** — correct relative paths from project root.
- **Actionable guidance** — "how to", not just description.
- **Agent-friendly** — write for both human developers and AI agents.
- **Lean** — every generated section consumes agent context; don't generate what no agent or command consumes.
