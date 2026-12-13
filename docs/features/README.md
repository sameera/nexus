# Features

One folder per feature. Each holds that feature's navigation index (`README.md`), linking the
epic issues delivered under it, plus any durable feature-level notes.

## The backlog

Deferred scope does not live here. An **epic stub** — a functional goal identified but not yet
planned — is an open GitHub issue carrying the single `needs-refinement` label, so the whole
cross-feature backlog is one query:

**[Open epic stubs](https://github.com/sameera/nexus/issues?q=is%3Aissue+is%3Aopen+label%3Aneeds-refinement)**
— `is:issue is:open label:needs-refinement`

That link is the authoritative inventory of unplanned work across every feature; the feature a
stub belongs to is recorded in its issue body, not as a label. Promote one with
`/nxs.epic <issue-number>`, which plans that same issue in place.

Two consequences follow from the single label:

- **Excluding stubs costs one negated filter** — `-label:needs-refinement`. A default triage view carries
  it once and sees no stub.
- **A stub is an epic issue**, so *every* query enumerating epics for planned work carries that
  same negation. An epic query without it counts work nobody has planned yet.

Ask for either form rather than spelling the label out, so a repository that renames it renames
its queries too:

```bash
nexus config backlog-query --form search
nexus config backlog-query --form exclude
```

## Feature index

| Feature                                                                    | What it covers                                                                   |
| -------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| [Artifact Prose Style](artifact-prose-style/README.md)                     | Plain-language rules for every human-facing artifact, at a resident cost worth paying. |
| [Codex Distillation](codex-distillation/README.md)                         | Reduce Codex distillation instructions by moving deterministic work into portable tooling while preserving judgment and approval gates. |
| [Concept Domain Taxonomy](concept-domains/README.md)                       | A curated domain taxonomy for the concept atlas, replacing derived headings.      |
| [Concept Store Capacity](concept-store-capacity/README.md)                 | Keeping concept pages cheap to load and their touches graph growable.             |
| [Concept Store Read-Back](concept-read-back/README.md)                     | Planning and conformance stages read the concept pages relevant to an epic, so recorded reasoning informs new work. |
| [Component Distribution](component-distribution/README.md)                 | Packaging, installing, and addressing Nexus components outside the target repo.   |
| [Executable Evidence](executable-evidence/README.md)                       | Analyze shows which guarantees and criteria rest on tests Nexus ran, and which rest only on model judgment. |
| [Issue Assets](issue-assets/README.md)                                     | Graphics and mockups filed alongside epic and decision-record issues.            |
| [Issue-Sourced Planning](issue-sourced-planning/README.md)                 | Planning surfaces on GitHub issues rather than committed files.                   |
| [Landed Change Intake](landed-change-intake/README.md)                     | Recording work that landed outside planning, so its reasoning still reaches the concept store. |
| [Model Guideline Alignment](model-guideline-alignment/README.md)             | Stage instructions kept in line with the Claude team's current prompting guidance for the model they run on. |
| [Multi-Repo Workspaces](multi-repo-workspaces/README.md)                   | The pipeline across code repos plus a hub docs repo.                              |
| [Pipeline Command Surface](pipeline-command-surface/README.md)             | The names and surfaces of the Nexus slash commands.                              |
| [PR-Driven Delivery](pr-driven-delivery/README.md)                         | Conformance, closure, and distillation against a merged pull request.            |
| [Pre-Epic Discovery](pre-epic-discovery/README.md)                         | Discovery of foggy initiatives into resolved decisions and epic stubs.           |
| [Queue Scratch Capture](queue-scratch-capture/README.md)                   | In-flight decision scratch as committed per-user subdirs in the queue entry.      |
| [Ranked PR Review](ranked-pr-review/README.md)                             | Reviewing a pull request, ranking the findings, and posting the ranking as one review. |
| [Scope Discipline](scope-discipline/README.md)                             | Keeping planning artifacts to the scope someone actually asked for.              |
| [Solo Delivery](solo-delivery/README.md)                                   | A lean lane for single-developer local projects: check, close and distill in one sitting. |
| [Unattended Epic Implementation](unattended-implementation/README.md)      | Implement a planned epic unattended, from stories to a reviewed pull request, with one `nexus` command. |

A feature folder appears here once it has an epic; the folder itself is created at that feature's
first epic filing.

## A feature that left

**Roadmap-Driven Learning** — turning a planned roadmap into hands-on lessons, theory placed just
before each exercise — is no longer a Nexus feature. The teaching stage ships as a package of its
own, and its feature notes, concept pages and open backlog went with it. Its concept slugs still
resolve in this repository as retired forwarding entries, and the stage is invoked as
`/nxsx.teach-plan` and `/nxsx.teach` once its package is installed.
