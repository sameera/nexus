# Nexus

**A Lean, Spec-Driven Delivery Pipeline for the Age of AI Agents**
## Quick Reference

[How this works](how-to-nexus.md)

## Get Started

Nexus installs **once for your user account**, then bootstraps each repository you use it in:

```bash
npm install -g @sameeraperera/nexus   # 1. the package  (needs Node 22.22.0+)
nexus install                   # 2. the Claude components, once per account
```

Then add one permission entry to your account-scoped `settings.json`, and run `/nxs.setup` inside
each repository. Full steps, and what each command touches: [Installing](#installing).

For **Codex**, use `nexus install --harness codex`, then invoke `$nxs-setup` inside Codex.
See [Using Codex](#using-codex) for the full command mapping. Both harnesses can be installed together.

## The Archaeology Problem

[![Watch the video](https://img.youtube.com/vi/EkZb5mK1j7o/0.jpg)](https://www.youtube.com/watch?v=EkZb5mK1j7o)

Spec-driven development was supposed to be the answer. Write the spec first, let the agents implement against it, keep the humans in the judgment seat.

Then you look at a repo six months in.

Layers of design docs nobody re-read after the first review. Per-task plans that drifted from the code the week they were written. Prose reports summarizing other prose reports. Somewhere in that sediment is the one decision that explains why the system works the way it does — and finding it is an excavation, not a lookup.

That's the failure mode nobody warns you about: **spec-driven development, done naively with AI agents, produces documentation archaeology.** The agents are happy to generate specs at the same rate they generate code. The artifacts pile up faster than anyone can validate them, and the human decisions that actually matter get buried under speculative paperwork.

We didn't fix the judgment problem. We relocated it into a document graveyard.

## The Hidden Cost

AI agents have collapsed the cost of generation — code *and* documents. What used to take hours now takes seconds. What used to require careful thought now requires a prompt.

But an inversion has happened:

**As generation cost approaches zero, judgment becomes the dominant constraint.**

We're not bottlenecked on typing anymore. We're bottlenecked on understanding, evaluating, and deciding. And every artifact generated ahead of a validated need makes that bottleneck worse, not better:

- **Speculative over-generation** — sprawling designs and per-task plans produced before scope is validated. Most of it will be wrong or irrelevant by the time it's needed, but all of it demands review time now.
- **Buried decisions** - When everything is written down, nothing is findable. The three decisions that mattered are indistinguishable from the forty that didn't.
- **Stale-by-default records** - A committed planning document is a second copy of the truth. The code moves; the document doesn't. Six months later you can't tell which parts still hold.
- **Judgment theater** - Review gates that rubber-stamp thirty pages nobody read are worse than no gates: they produce the feeling of rigor without the substance.
- **Compounding correction costs** - The asymmetry is brutal: generation is cheap, comprehension is expensive, and correction is catastrophic. Decisions you never consciously made are the ones that hurt most at 2 AM.

**This is not a problem that discipline alone will solve.** You cannot self-regulate in the presence of unlimited acceleration. The system itself has to refuse to produce artifacts that don't earn their keep.

## The Nexus Thesis

**Generation is cheap. Judgment is not. Artifact volume — code or documents — is no longer a meaningful signal of progress.**

The bottleneck has shifted. What matters now is not how much you can produce, but how well you can exercise judgment over what gets built. How clearly scope is validated before anyone commits to it. How findable the "why" is when you need it later.

So Nexus runs on one rule:

**Every artifact must force a human decision, or it gets cut.**

No speculative HLDs. No per-task plan files. No prose reports ahead of validated scope. If a document doesn't put a real choice in front of a real person, Nexus doesn't generate it.

## What Nexus Does

Nexus is a lean, spec-driven delivery pipeline. It assists Product and Project management — turning intent into validated, decision-grade specs — and leaves implementation to engineers.

That division of labor is deliberate:

1. **Nexus plans and gates the work.** It turns a capability description into a right-sized epic, decomposes it into user stories, records the architectural "why", and checks the finished build against what was promised.

2. **Engineers (and their agents) write the code.** Nexus stops decomposing once a story is small enough to ship and verify on its own. The user story — not the technical task — is the terminal planning unit. How a story gets implemented is the engineer's call, made with whatever tools they choose.

3. **Decisions live where the work lives.** Epics, stories, and decision records are GitHub issues — visible, linkable, and closed when done — not markdown files quietly rotting in a `docs/` folder.

4. **The "why" outlives the epic.** When an epic closes, a distiller drains its validated decisions into a living concept store. The durable record isn't a pile of historical documents; it's a curated map of what the system is and why. That's the answer to the archaeology problem: you read the concept page, not the dig site.

## The Pipeline

```
setup → (discover when foggy) → epic → decision-record → analyze → close → distill
```

Implementation sits between the decision record and analyze; engineers own it.

1. **Setup** (`/nxs.setup`)
    - One-time bootstrap: detect the stack, generate the system standards, interview for product context.
    - Five questions, not fifty. Judgment applied once, up front.

2. **Discover** (`/nxs.discover`) — only when the initiative is foggy
    - **Oversized is not underspecified.** Big but clear is `/nxs.epic`'s job: it decomposes the scope into epic stubs. Foggy is different — the split itself hangs on decisions nobody has made, so slicing it into work-shaped stubs would be a guess.
    - A **multi-session loop**. Its unit is the **decision ticket**: a question whose resolution is a decision, never a slice of build work. One decision is resolved per session.
    - Its output is **functional goals sharp enough for `/nxs.epic` to file** — a one-line goal, a small estimate, candidate story titles. That is the whole destination; nothing else ends a discovery.
    - A discovery can be **shared by ordinary git operations**. Push it to a fork, hand it to the domain expert who can answer a question, pull their resolution back. No review gate, no approval command, no rule about who may work it.
    - **Discovery writes nothing to GitHub.** No issue, no comment, no label, at any point. The issues appear when `/nxs.epic` consumes the finished discovery, through the same emission path every other stub goes through.
    - *First iteration:* the store is a committed folder under `.nexus/discovery/`, holding a discovery doc and one file per ticket.

3. **Epic** (`nexus epic "<description>"`, or `/nxs.epic` inside a session)
    - Natural-language intent in; a right-sized epic with user stories and acceptance criteria out.
    - Approval happens at a decision-grade digest — you approve the decisions, not a wall of prose.
    - On approval, the epic and one issue per story are filed together. Oversized scope is cut into epic stubs instead of inflating the epic.
    - If the intent turns out to be underspecified rather than oversized, `/nxs.epic` stops and refers you to `/nxs.discover` instead of filing work-shaped stubs.

4. **Decision record** (`nexus decision-record <N>`, or `/nxs.decision-record` inside a session)
    - The focused "why": key decisions with refuted alternatives, invariants, risks. Tiered by complexity — a simple epic gets a short record.
    - Filed as a sub-issue of the epic. Approval is closing that issue. No shadow copies.

5. **Implementation** - engineers build the stories. Nexus stays out of the way.

6. **Analyze** (`nexus analyze --pr <N>`, or `/nxs.analyze` inside a session)
    - The conformance gate: does the build do what the planning said?
    - Checks the implemented code against acceptance criteria, success metrics, and the decision record's invariants — and refuses to run against an unapproved record.

7. **Close** (`nexus close --epic <N>`; `/nxs.close` relays to it)
    - A plain command that runs no model and asks nothing. It writes the close record from the pull requests' verdicts: what was decided, what deviated and why, what was deferred. Answers and waivers are posted on the pull request and recorded by `/nxs.analyze` before close runs; anything missing is a stop that names its remedy.
    - Approved deferred scope becomes backlog issues, not a forgotten section in a document. The epic issue gets a durable close comment and is closed.

8. **Distill** (`nexus distill --pr <N>`, or `/nxs.distill` for an attended run)
    - Drains closed epics into the concept store via a reviewed PR.
    - After `nexus close`, `nexus distill --pr <N>` runs the distillation unattended in the worktree close prepared and prints the distillation PR's URL, or the reason it stopped. See [Distilling with one command](#distilling-with-one-command).
    - Per-concept pages are updated with the epic's validated decisions; the temporary planning artifacts are deleted. The record that survives is the one you'll actually read.

## The Difference

Without a pipeline:

```
You: "Agent, write me a spec, then build it"
Agent: *generates a 30-page HLD and 2,000 lines of code*
You: "...approved, I guess?"
*Six months later*
You: *grepping through stale markdown at 2 AM, trying to find why the queue is shaped like that*
```

With Nexus:

```
Product: /nxs.epic — intent becomes stories small enough to ship and verify, filed as issues
Lead: /nxs.decision-record — the "why" is three decisions with refuted alternatives, approved by the team
Engineers: implement each story their way, with their tools
Lead: /nxs.analyze — the build is checked against the promises made at planning
Lead: nexus close — deviations recorded, deferred scope filed, epic closed with a durable trail
/nxs.distill — the validated decisions merge into the concept store; the scaffolding is deleted
*Six months later*
You: *read one concept page, see the decision and the alternative it beat, fix the bug in 10 minutes*
```

Same code ships. Different journey. Different outcome. **The decisions stay findable, and the humans made them.**

## Who This Is For

Nexus is for teams who:

- Realize that acceleration without judgment is just accumulating debt
- Want spec-driven development without the documentation graveyard it usually produces
- Believe a spec's job is to force decisions, not to exist
- Want product intent, architectural rationale, and delivered code to stay traceably connected
- Are tired of inheriting decisions nobody consciously made

If you're happy letting agents generate artifacts faster than anyone can judge them, Nexus isn't for you.

If you believe that **judgment trumps output**, you're in the right place.

## Why Now

Something fundamental has changed. We are living through a **structural shift in software economics**:

- Generation cost: near zero — for code and for documents
- Comprehension cost: unchanged
- Correction cost: exponentially higher

Traditional practices assumed generation was expensive, so more documentation always looked like more rigor. That assumption is dead. When an agent can produce a plausible 30-page design in a minute, documentation volume stops being evidence of thought — and starts being a place for thought to hide.

**Incremental improvements to current workflows are insufficient.** You cannot iterate your way out of a structural shift. You need a system that is lean by construction: one that generates the few artifacts that force decisions and refuses to generate the rest.

Nexus exists because this problem did not exist at this scale before AI agents, and it will not solve itself.

## Philosophy

We're not anti-AI, and we're not anti-spec. We're anti-sediment.

AI agents are incredibly powerful tools. But **power without constraint is chaos** — and in spec-driven development, chaos looks like a wall of well-formatted documents nobody has judged. Nexus provides the constraint: validated scope before decomposition, an approved "why" before implementation, a conformance check before close, and a distilled concept store instead of an archive.

This is about recognizing that the scarce resource is human judgment, and spending it only where a real decision lives. Everything else — the plans, the reports, the intermediate scaffolding — either serves a decision or gets cut.

Because at the end of the day, you're not paid to generate artifacts. You're paid to build systems that work, that you understand, and whose "why" you can still find a year later.

Nexus helps you do that.

## Status

Nexus is in active development. We're building this in the open because we think this problem matters, and we're not the only ones who've noticed it.

**Built with the conviction that slow is smooth, and smooth is fast - but only when every artifact earns its place.**

# Structure

```
docs
├── product
|   ├── context.md               // High-level product context for the agents.
└── system
    ├── standards
    |   ├── api_patterns.md
    |   ├── task_labels.md       // Labels for Github Issues (used with nxs.tasks)
    └── stack.md                 // The technology stack of the product.
```

# Project instructions

Use `CLAUDE.md` for Claude Code or `AGENTS.md` for Codex. Add the following to the appropriate file
(replace `CLAUDE.md` with `AGENTS.md` for Codex):

```markdown
# Project Structure

This repository root contains:

- `CLAUDE.md` (this file)
- `docs/system/standards/` - shared standards and configurations

When any command or agent references paths under `system/`, `docs/`, or `scripts/`, treat them as relative to this repository root, not as absolute filesystem paths.
```

The Nexus slash commands are not part of your repository: they come from the component set installed once for your account.

# Requirements

Nexus runs on one runtime, and an adopter supplies only that:

- **Node.js 22.22.0 or newer** — runs the `nexus` executable.

Supported platforms are **macOS and Linux**. A release targets POSIX-like environments only; on Windows, run Nexus inside WSL.

# Installing

Nexus supports **Claude Code and Codex**. Both run the same pipeline stages and portable CLI.
Claude remains the default for existing installations. For Codex, install the package as below,
then follow [Using Codex](#using-codex); the Claude permission instructions do not apply to Codex.

Nexus's components — the slash commands, agents and skills Claude Code loads — are installed **once
for your user account**, not once per repository. Getting the package onto your machine and its
components into your account is two steps (1 and 2); granting permission and bootstrapping a
repository (3 and 4) follow once each.

## 1. Install the package

Nexus is published to npm as `@sameeraperera/nexus`. Install it globally:

```bash
npm install -g @sameeraperera/nexus
```

That places one executable — `nexus` — in the global binary directory your Node
installation already exposes. Whatever installed Node (nvm, fnm, volta, Homebrew, a system package)
put that directory on your `PATH`; Nexus edits no shell startup file, so removal has none to undo.

Verify from a directory that is not a Nexus checkout:

```bash
nexus version
```

Nexus checks npm for new releases in the background. A successful check is good for 12 hours,
and a failed check is retried after 1 hour. After a check finds an update, subsequent commands
print the installed version, latest version, and both update steps to stderr: update the package
with `npm install -g`, then run `nexus install`. `nexus version` reports the installed version as JSON on stdout.

If the shell cannot find it, the global binary directory is missing from `PATH` — `npm prefix -g`
names it.

To hold a particular release rather than the newest, name it: `npm install -g @sameeraperera/nexus@<version>`.

## 2. Install the components for your account

```bash
nexus install
```

`nexus install` does the following:

1. Resolves the Claude configuration directory — `$CLAUDE_CONFIG_DIR` when you have set it, otherwise `.claude` in your home directory — and prints the location it resolved before changing anything. A `$CLAUDE_CONFIG_DIR` that is set but unusable is an error; Nexus never quietly installs somewhere else.
2. Mirrors the Nexus-managed component set (commands, agents, skills — the `nxs`-prefixed files) into that location, overwriting managed files in place.
3. Removes `nxs`-prefixed files that are no longer part of the managed set, so re-running always converges to the current component set (an idempotent refresh).
4. Leaves everything else at that location untouched — your own commands, agents and skills, and your `settings.json`, are never modified or deleted.

Installing is two steps on purpose. A package-manager lifecycle script is blocked by default in some package managers and commonly disabled in continuous integration, so a share of installs would end silently with no component set and no error — and the second step has to print text you must act on anyway.

## 3. Grant the executable permission, once

Add this entry to your account-scoped settings file (settings.json at the install location),
not to a repository-local one:

    Bash(nexus:*)

Nexus writes no settings file. Adding it is your action.

The entry is a trailing-wildcard prefix, so one entry covers every verb and every argument list. Approving the permission prompt interactively instead saves the grant to the repository you happen to be in, and offers you no scope choice — you would re-approve once per repository, while the install itself is once per account.

## 4. Bootstrap each repository

The account-level install makes the `/nxs.*` commands available everywhere; it decides nothing about
any one repository. Inside each repository you want to run the pipeline in, start a Claude Code
session and run

```
/nxs.setup
```

It detects the stack, writes the system docs and standards, seeds the templates the stages read, and
interviews you for the product context. It is a one-time bootstrap per repository — re-run it later
only to refresh the product context.

Nothing about `/nxs.setup` installs components: the slash commands it is invoked through came from
step 2, and a repository never carries its own copy.

## Using Codex

After installing the npm package, run:

```bash
nexus install --harness codex
nexus version --harness codex
```

This generates native skills under `~/.agents/skills`, the account location described in the
[official Codex skills documentation](https://learn.chatgpt.com/docs/build-skills). `CODEX_HOME`
controls Codex configuration, not this skills location. Nexus writes no Codex configuration or
permission settings. Restart Codex if the new skills do not appear.

Inside Codex, invoke a stage by its skill name:

| Claude Code | Codex |
| --- | --- |
| `/nxs.setup` | `$nxs-setup` |
| `/nxs.discover` | `$nxs-discover` |
| `/nxs.epic` | `$nxs-epic` |
| `/nxs.decision-record` | `$nxs-decision-record` |
| `/nxs.analyze` | `$nxs-analyze` |
| `/nxs.close` | `$nxs-close` |
| `/nxs.distill` | `$nxs-distill` |
| `/nxs.council` | `$nxs-council` |
| `/nxs.fix` | `$nxs-fix` |
| `/nxs.intake` | `$nxs-intake` |
| `/nxs.hld` | `$nxs-hld` |
| `/nxs.decision-review` | `$nxs-decision-review` |

Arguments follow the skill name, for example `$nxs-epic Add team invitations` or
`$nxs-analyze --pr 123`. These are prompts in Codex, not shell commands. Skills require explicit
invocation; a stage loads its helpers as needed. The standalone setup interview is
`$nxs-product-context`, while `$nxs-setup` runs the entire bootstrap.

Codex setup uses `AGENTS.md` for project instructions. Approval gates still require an explicit
answer: when the client cannot show selectable choices, Codex asks in conversation. Review roles
use subagents when available, otherwise Codex performs the reviews sequentially and discloses that
they were not independent runs. The CLI and GitHub workflows still need the same local tools and
credentials (`nexus`, git and authenticated `gh`).

You can install both harnesses. `nexus install` continues to refresh Claude; re-run
`nexus install --harness codex` after a package upgrade to refresh Codex. To remove Codex's skills:

```bash
nexus uninstall --harness codex
```

This leaves Claude's installation intact. Remove both component sets before uninstalling the npm
package if you installed both. Repository-local installation is also available with
`nexus deploy --harness codex --target <repository>`, which writes `.agents/skills`; prefer the
account installation to avoid duplicate skills. `migrate-components` remains a Claude migration
command for the old committed component layout.

`nexus implement` can also use Codex for the unattended implementation and fix loop:

```bash
nexus implement 123 --harness codex
```

It uses [`codex exec`](https://learn.chatgpt.com/docs/non-interactive-mode) with a fresh session for
each stage and a `workspace-write` sandbox. Pass additional `codex exec` options after `--`.
The command pushes the implementation branch and opens a draft pull request; run it only when
that publication is intended.

`nexus implement` builds each story in its own fresh session, in blocked_by order. After each
session the command checks the story's one commit and runs the test command before it pushes and
starts the next story. Story sessions run on the implementing model and fix rounds on the planning
model. On Claude Code these default to Sonnet and Opus; set `implementing-model` or `planning-model`
in the `claude` or `codex` section of `.nexus/config/settings.yml`, or pass `--implementing-model` or
`--planning-model` for one run. Codex has no default model.

Once a trusted verdict is on the pull request, every analyze round runs as `/nxs.analyze --pr <N>
--resolve`, so it judges only what changed and carries the other open items forward. That covers
every round after a fix round, and a re-run's first round when an earlier run left a verdict. With
no trusted verdict the round judges the whole pull request. A revised decision record still makes
analyze judge in full.

The loop ends where analyze's own gate ends. The command marks the pull request ready when the
newest trusted verdict for the head has no open Critical or High item and a passing test run exists
for that head. Medium items start no fix round and do not keep the loop running; they stay on the
verdict, and the finished run status names them for you to decide. Low items are never fixed.

A fix round reads every decision and guarantee of the record that governs the code it changes, not
only the ones an item cites. An item whose fix would contradict the record, is architectural, or
would force a choice between two designs is an escalation: the round changes no code for it. The
round still fixes and commits every other item, and the command pushes those fixes before it stops
and names each escalation, so you can decide it or revise the record. No verdict has judged that
pushed head yet; the next run's first analyze does. A round with only escalations pushes nothing.

## Running the test suite at a pull request's head

`nexus implement` needs a declared test command. Name it with `--test-command <cmd>` or declare it
once as `test-command` in the `github:` block of `.nexus/config/settings.yml`. With neither, the
command refuses before any agent runs; the implementation agent never picks a suite.

Before any agent session starts, `nexus implement` runs that command once at the commit the run
branch starts from: the base branch's tip on a new branch, or the branch's fork point on a re-run.
If it fails there, the command refuses and shows the failing tests, so a suite that already fails on
untouched code costs no story. When a story's own check fails only in tests that the test report
files under files the story did not change, the command keeps that commit on the local run branch,
unpushed, and stops for a re-check; a re-run runs the test command at it again before any session.
Any other failed check, a check with no test report, or a failing test the report files under no
file is rejected as before.

Nexus runs that command itself with `nexus test-run --pr <N>`, which runs no model. It refuses
unless your checkout is clean and at the pull request's head. Without `--command` it reads the test
command from the base branch's committed settings, never from the pull request. `nexus implement`
calls it before every analyze round, stops on a failing suite and leaves the pull request a draft.
Before each of those test runs it waits until GitHub reports the commit it just pushed as the pull
request head, for up to 3 minutes. If the head never matches, the run stops and names the pushed
commit, the head GitHub reported and the timeout.
On a pull request you built by hand, run it from your own checkout before `/nxs.analyze --pr <N>`.

Each run of the command, in `nexus test-run` and at every point where `nexus implement` runs it, gets
a fresh folder of its own. `TMPDIR`, `TMP` and `TEMP` point at it, `NEXUS_TEST_REPORT` names a file
inside it, and it is removed when the run ends. The folder is made under the `worktree-path` base of
your main checkout's settings, in `_nexus-tmp`. With no base declared, or with one inside the
checkout, it is made under the system temporary folder. Folders an interrupted run left in
`_nexus-tmp` are removed by a later run once they are a day old.

A run needs 256 MiB free on that folder's disk. With less, the command does not run. A failed run
that left less says nothing about the code, so it is not retried or reported as a real failure. In
both cases Nexus names the disk and posts no result. `nexus implement` keeps a story's commit on the
local run branch, unpushed, and a re-run checks it again.

Make your test command write a JUnit-style report to that path, so each test named after a
guarantee (`<epic>:G<n>`, such as `1087:G3`) gets its own outcome. For vitest:

```bash
vitest run --reporter=default --reporter=junit --outputFile.junit="$NEXUS_TEST_REPORT"
```

Until the command writes a report, the exit status still gates the run, but no named test counts and
no named test result is shown.

## Starting the planning stages with one command

The epic, decision-record and analyze stages each start from one `nexus` command:

```bash
nexus epic "Add team invitations"
nexus decision-record 123
nexus analyze --pr 77 --resolve
```

Each starts one interactive Claude Code session in your current checkout and hands it the matching
slash command with your arguments, unchanged and in the order you typed them. You answer the stage's
gates in that session, exactly as when you opened it by hand. `nexus decision-record` takes the epic
as `123` or `'#123'` and starts the same session either way.

The session runs on the planning model the `claude` section of the settings declares — Opus unless
another is set — so one setting governs these commands and the planning session of `nexus
implement`. `--planning-model <model>` names another model for one run; it is the command's flag and
never reaches the stage's arguments. A verb with nothing to start refuses, names its usage and
starts no session. `nexus --help` lists all three with the slash command each one starts.

## Distilling with one command

After `nexus close` succeeds, run:

```bash
nexus distill --pr <N>
```

`<N>` is any merged pull request of the closed epic. The command finds the worktree close prepared,
starts one Claude Code session there and runs `/nxs.distill --unattended`. It asks nothing. It
reports success only when GitHub shows an open distillation pull request, and it prints that pull
request's URL. Otherwise it prints the stop and the distillation's final message, and exits
non-zero. The review of the distillation pull request is the only approval the run needs.

In a workspace hub, run it from the hub's own checkout. The session then starts in that checkout and
runs `/nxs.distill <worktree> --unattended`, because the member repos sit beside the hub's checkout,
not beside the worktree. A member checkout is refused: its closed epics are distilled from the hub.

The harness must already be installed and signed in. `--harness codex` runs the session under
Codex instead.

**The permission default.** A session nobody watches cannot answer a permission prompt. So by
default the claude session runs with `--permission-mode auto`, which lets Claude Code approve tool
calls itself. The command refuses when auto mode is not available to your account. Under Codex the
default is the `workspace-write` sandbox. The command prints the mode before every session. To use
another mode for one run, pass `--permission-mode <mode>`.

The run's log and outcome are written to `.nexus/tmp/distill-run-epic-<N>/` in the main checkout. When
you no longer need the worktree, remove it with `nexus distill cleanup <N>`. That also deletes the
run's log and outcome.

## Removing Nexus

```bash
nexus uninstall          # first: clears the installed component set
npm uninstall -g @sameeraperera/nexus
```

Run `nexus uninstall` **before** removing the package. The verb ships inside the package, and your package manager has no record of a component set copied into the configuration directory, so removing the package first leaves the components behind with nothing left to clear them.

## Repositories that still carry committed components

Earlier versions installed the components into each repository's `.claude/`. Run

```bash
nexus migrate-components
```

once inside each such repository. It removes the Nexus-namespaced files it finds under `.claude/` — including at that directory's own root — and adds namespaced ignore entries so they do not come back. It removes only files git tracks, stages nothing and makes no commit, so the removals arrive as ordinary working-tree changes for you to review and commit yourself.

`nexus deploy`, which installs the components into one repository, still works, but per-repository deployment is no longer the supported arrangement.

For multi-repo workspaces, the same CLI declares and inspects the workspace: `nexus workspace init`, `nexus workspace status`, and `nexus workspace add-repo`. Workspace initialisation deploys no components — they come from the install location. After the components are installed, run `/nxs.setup` inside a repo for the per-repo judgment pass (stack docs, standards, product context).

## The templates the stages read

Two stages, setup and `/nxs.decision-record`, read a template: the standards template, and the decision-record templates. They are read from the installed release, so a repository needs no template files of its own, and a template change reaches every repository with the next release. A stage asks for a template by name:

```bash
nexus template-path decision-record-template.md
```

It prints where the installed release keeps that template. It never answers from the repository and never falls back to another source; if the release lacks the template, it exits non-zero and says where it looked.

`nexus seed-templates` is retired. It writes nothing and exits non-zero. A `.nexus/config/templates/` folder a repository already holds is left in place and is no longer read, so you may delete the decision-record and standards templates in it.

# Upgrading

Upgrade the package, then re-run `nexus install`:

```bash
npm install -g @sameeraperera/nexus@latest
nexus install
```

The mirror converges: components dropped from the managed set are removed, and files you own are untouched. `nexus version` reports what you are now on.

If you are coming from a version that deployed components into each repository, run `nexus migrate-components` once in each of those repositories (see above). While both a repository-local and an account-level component set resolve, every `nexus` invocation writes a diagnostic naming both locations to standard error.

The permission entry belongs to your account rather than to any repository:

Add this entry to your account-scoped settings file (settings.json at the install location),
not to a repository-local one:

    Bash(nexus:*)

Nexus writes no settings file. Adding it is your action.

# Contributing to Nexus itself

Working on Nexus rather than with it? Read `CONTRIBUTING.md`. Nexus's own components are authored
outside the directory the harness loads, and the maintainer's loop points the install location at a
checkout — neither is something an adopter needs.
