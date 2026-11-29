# The epic resolver

This page is for people who maintain the epic resolver, `nexus epic-resolve`. It records why the
resolver works the way it does. The shipped `nxs-epic-resolve` skill holds only how to call the
command: its usage, its output and its exit codes. That keeps a session that loads the skill from
paying for this rationale (epic #1099, decision record #1106, D6).

## Purpose

The resolver rebuilds an epic from the issue graph. It is the shared base of issue-sourced planning.
`/nxs.epic` commits nothing at planning time, so every stage (`/nxs.decision-record`, `/nxs.analyze`,
`nexus close`, `/nxs.epic --from`) and `nexus implement` gets the epic by resolving its issue number
through this one command. They all see the same reconstruction. No stage loads the skill to do
it; each runs the command.

Given an epic issue number, which is the only join key, the resolver fetches the epic issue body,
its story sub-issues, and each story's native `blocked_by` dependencies. It writes them in the
existing `epic.md` field shape (frontmatter, `## User Stories` and `## Implementation Sequence`) to
a gitignored scratch path. The output is:

- **Deterministic and byte-identical** on a re-run against an unchanged issue graph. Stories are
  ordered by ascending issue number, never by GitHub's return order. The sequence table is rebuilt
  from the live dependency edges, never from a stale table baked into the issue body. No volatile
  field, such as a timestamp or a run ID, is ever written.
- **Fail-closed.** Any referenced sub-issue that cannot be fetched is a hard non-zero exit that
  writes no output. A dropped story never passes as an epic with fewer stories.
- **Ephemeral.** It is written under `.nexus/tmp/`, which git ignores, so a run leaves `git status`
  reporting no new tracked file.
- **Keyed on issue numbers only.** A story is `### Story #<issue>:`, and the sequence table's rows
  and `blocked_by` cells are `#<issue>`. The `STORY-<epic>.<seq>` reference belongs to `/nxs.epic`'s
  pre-filing batch, where no issue numbers exist yet. Deriving it again here would give each story a
  second, positional name. That name would shift whenever the epic is re-scoped, while the issue
  number beside it stayed correct.

The frontmatter carries only what a bare epic issue can give back: the `epic` title and the `link`
number. Fields the filing skills strip (`complexity`, `feature_path`, `slug` and the rest) are left
out, never invented. When the issue carries its `nexus:epic-meta` block, the planning frontmatter in
it comes back as filed, with only `link` reset. That includes `feature_issue`, so a rebuilt epic
names the same feature issue it was filed with.

## The decision-record sub-issue

An epic's decision record is a sub-issue of the epic issue, so the sub-issue set is mixed. The
resolver identifies the record sub-issue positively and keeps it out of the story set. Otherwise
every stage that iterates stories (design coverage, conformance, close's all-stories-closed gate)
would act on a phantom story.

- **Classification** comes only from the shared publishing resolver (`nexus config resolve …`). The
  declared `classification` mode selects the record label or the record issue type. Nothing here
  parses `settings.yml`, and there is no fallback guess. A classification that cannot be resolved is
  the named diagnostic `record-classification-unresolved`.
- **Recoverable fields.** When a record sub-issue exists, the frontmatter carries `record: "#<n>"`
  and `record_state: open | closed` (closed means approved), and the printed JSON carries
  `record: { number, state }`. An epic with no record sub-issue gets neither field, never a
  placeholder.
- **At most one.** Two record sub-issues stop the resolver with `multiple-record-subissues`. It never
  picks one silently.

## Unplanned epics

An epic stub is an epic issue that has been identified but not yet planned. It carries the
repository's declared unplanned label, has no planning meta block, and has no story sub-issues.
Resolving one would give an epic whose story set is empty. Every downstream stage would read that as
"an epic that plans nothing", not "work nobody has planned".

So the resolver refuses it by name: `epic-not-planned`. The diagnostic names the label it found and
points at `/nxs.epic <n>` to plan the stub. The label is read through the shared publishing resolver
(`unplanned-label`), never hard-coded. The check applies on every path, with `--require-epic` or
without it, because every stage that rebuilds an epic can meet one.

## Initiatives

An initiative is the parent issue that the stubs of one coherent decomposition are filed under. It
is a planning container: no code is delivered against it, and it is never the target of a decision
record or a conformance check. Left alone, it would resolve as an epic whose child epics read as its
stories.

So the resolver refuses it by name: `is-an-initiative`, on every path, with `--require-epic` or
without it. The marker is read through the shared publishing resolver (`initiative-label`, or
`initiative-type` under `classification: types`), never hard-coded. The check reads only that marker.
It adds no failure for an issue that is not an initiative, and none in a repository that declares no
initiative marker. An issue that also carries the epic marker is an epic. An epic that has an
initiative above it resolves like any other epic: the resolver never reads an epic's parent to decide
this.

## Features

A feature issue is the GitHub issue a feature is filed as, in a repository that records features as
issues (`github.features: types` or `labels` in the publishing settings). Epics are related to it and
are never its sub-issues. It is a planning record: no code is delivered against it, and it has no
stories or decision record. A feature issue has no parent, so left alone it would resolve as an epic
with no stories.

So the resolver refuses it by name: `is-a-feature`, on every path, with `--require-epic` or without
it. The marker is read through the shared publishing resolver, never hard-coded: `feature-label`,
whose built-in is `feature`, under `github.features: labels`, or `feature-type` under
`github.features: types`, which has no built-in. The check reads only that marker, and only when
`github.features` is `types` or `labels`. A repository that keeps features in the docs tree reads no
issue as a feature, and one on `types` that declares no feature type has none either. An issue that
also carries the epic, story, record or initiative marker is that kind.

## Withdrawn stories

Re-scoping an epic leaves its cancelled stories behind as closed sub-issues. That is where the
supersession trail belongs, but they are no longer scope. Label such a story `wontfix` or `invalid`
and the resolver drops it. It is absent from `## User Stories` and from the sequence table, and any
`blocked_by` edge onto it is dropped, not left pointing at work that will never ship. The surviving
stories keep their own names, because those names are their issue numbers.

- **Closure state is not the signal.** A delivered story is closed too, so withdrawal must be said
  explicitly. Closing a story as not planned does not, on its own, remove it.
- **The match is exact**, case-folded like GitHub's label namespace: `wontfix-followup` is a live
  story, not a withdrawal.
- **Never the record.** A record sub-issue is kept whatever labels it carries. Its own withdrawal is
  the approval question, which downstream stages decide from `record_state`.

## Targeting, side effects and the output file

- **Targeting comes from the workspace resolver**, never a fresh heuristic. In a workspace it queries
  the hub repository's issues; in a single-repo checkout it queries the local repository.
- **Read-only.** It fetches through `gh` (issue view, the sub-issues and sub-issue-type GraphQL
  queries, the `dependencies/blocked_by` REST endpoint) and reads classification through the shared
  publishing resolver. It creates, edits, closes and labels nothing.
- **`--require-epic`** validates that the target is an epic before writing anything: a story
  sub-issue fails `not-an-epic`, and a number that does not exist fails `epic-not-found`, each with no
  output. This is the `/nxs.epic --from` security boundary. The internal stages leave it off, because
  they resolve epics they already know are epics.
- The written `epic.md` is ephemeral and ignored by git. Treat it as a derived artifact: never commit
  it, and never link it from an issue.
