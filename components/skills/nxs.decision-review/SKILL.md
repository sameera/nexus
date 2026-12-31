---
name: nxs.decision-review
description: Review one epic's decision record with the lead before it is approved. Checks the record against the epic, its stories and the lead's own decisions for drift, over-specification, unbacked guarantees and choices the lead never weighed, then walks each open choice with the lead one message at a time. Drafts the issue changes and a review comment (or a `--revise` run for the lead's own record) and writes nothing to GitHub until the lead approves the draft. Never edits, opens or closes the record. Use when the lead runs `/nxs.decision-review <epic-or-record-number>` on an open or approved decision record.
argument-hint: <epic-or-record-number>
disable-model-invocation: true
---

# nxs.decision-review

Review a decision record the way a lead reviews it in person. The epic, its stories, their
acceptance criteria and the lead's decisions are the authority. The record follows them, never the
other way round. The review catches three faults:

- **Drift.** Something the lead turned down, or never adopted, comes back as a decision, a
  guarantee or a release condition.
- **Over-specification.** Mechanism, limits, refusals or obligations that no criterion, metric or
  story asks for. Each one costs build time, adds a way to fail, or both.
- **Choices nobody weighed.** A question with product impact (a default, a failure mode, an owner,
  a reversal of an earlier rule) that the record settled without the lead.

**Finish line:** the approved issue changes are made and read back, and the review comment is
posted (or, for the lead's own record, the `--revise` run is named), with the Phase 8 report. Or
the unwritten draft, when the lead chose not to write it. Or a refusal that names what is missing.

**Gates:** each choice in Phase 4, and the draft gate in Phase 6.

Load the `nxs-run-discipline` skill at the start. It governs when this run stops and the layout of
the completion report. Load the `nxs-issue-reference` skill before writing any issue number into a
comment, an issue body or the report.

# User Input

```text
$ARGUMENTS
```

`$ARGUMENTS` is the epic's issue number or its decision record's: `674`, `#674`, `693` or `#693`.
The resolver takes a bare number only, and refuses anything else.

# Scope

A run reads GitHub, the workspace's checkouts and the concept store. Its working files go under the
gitignored `.nexus/tmp/decision-review/`. Nothing is written to GitHub before the draft gate in
Phase 6. After that gate it writes only what the lead approved there: the issue changes (new
issues, edited issue bodies and titles, parent links), the review comment on the record, and a
pointer comment on any earlier record this record overrides. It never edits the record's body, and
it never reopens or closes the record. A revision of the record belongs to its author, or to
`/nxs.decision-record --revise` when the lead wrote it. It changes no code and touches no pull
request.

# Phase 0 — Resolve the epic, the record and the sources

Run exactly this. Keep the quotes: a shell reads an unquoted `#674` as a comment.

```bash
nexus decision-review prepare '$ARGUMENTS'
```

- **Exit 2:** not a bare issue number. Ask the lead for the epic's or the record's issue number.
- **Exit 1:** show its message verbatim and stop, writing nothing. It refuses an epic with no record
  (*run `/nxs.decision-record N` first*), a story's number, a withdrawn record (closed as not
  planned) and a failed read.
- **Exit 0:** one JSON object. `dir` is the run folder for every working file below. `checkouts`
  names where the code is: read it there, pulling nothing and switching no branch.

Take the issues repository from `issuesRepo`, never again from configuration. **Every `gh` call
on the issues repository carries `$REPO_ARG`:**

```bash
ISSUES_REPO="<issuesRepo, or empty when it is null>"
REPO_ARG=""; [ -n "$ISSUES_REPO" ] && REPO_ARG="-R $ISSUES_REPO"
```

`recordApproved: true` means the outcome is a revision request on an approved record; say so in the
summary. `outcome` says how the review ends: `review-comment` when someone else wrote the record,
`revise-run` when the lead wrote it (Phase 5).

# Phase 1 — Read the sources, in order of authority

Read every file below before judging anything, whole. The command copies each issue's own words
and judges nothing. When two sources disagree, the earlier one wins.

1. **The lead's decisions**: which proposals the lead took, trimmed or turned down while the epic
   was planned, and why. They are in `files.epicComments` (the epic's and each story's comments),
   `files.initiative`, and any decision this session or the project's memory holds. When the
   record leans on a decision you cannot find written down (an engineer's proposal it keeps
   quoting, a dropped feature it still designs for), ask the lead before treating it as settled
   either way.
2. **The epic and its stories** in `files.epic`: description, success metrics, smallest usable
   version, assumptions, out of scope, and every acceptance criterion in its live wording.
3. **The parent initiative and the epic's siblings** in `files.initiative`: execution order, the
   other epics and every deferral stub. A sibling often owns work the record assigns. Read
   `files.closedSiblingComments` (mostly close records) when a finding turns on a closed sibling.
4. **The decision record**: `files.recordBody` and `files.recordComments`. Review the record as it
   stands now, after any revision its comments record.
5. **Every issue the record cites**, in any repository: each `cited` entry's `file`, with its kind
   and, for a pull request, whether it merged. A claim the record makes about another issue is a
   finding until that issue confirms it. An `unreadable` entry is unconfirmed: say so in any
   finding that rests on it.
6. **The concept pages** the epic lists, and the record's concept-store changes against them.
7. **The code**, only to answer a question a finding raises, such as whether a capability exists
   for users or only inside a library.

# Phase 2 — Dissect the record

Take every decision, guarantee, risk, approval-brief line and concept-store change in turn, and ask
the questions below. **Verify every finding before raising it**: quote the record's line and the
line of the issue, code or page it conflicts with. Drop a finding you cannot verify, or turn it
into a question for the lead. Never assert it.

1. **Drift.** Does an item the lead turned down, trimmed or never adopted come back? For example,
   a declined proposal that returns as a decision, numbers the lead called invented that return as
   limits, or a dropped release task that returns as a risk.
2. **Over-specification.** Does the record add a mechanism, optimisation, limit or refusal that
   no criterion, metric or story asks for? Name its cost (build time, fragile code, new failures,
   new refusals), what it saves, whether anyone measured the saving, and the simplest alternative
   that is always correct.
3. **Unbacked guarantees.** Does a guarantee have no acceptance criterion behind it? A guarantee
   binds the build, so either a criterion is added or the guarantee goes.
4. **Ownership calls.** Does the record assign work to another epic or team (a route, a story, a
   release task) when the lead never decided who builds it?
5. **Obligations handed to other issues.** When the record says another issue carries something,
   does the cited issue say it? If not, the record created an obligation nobody holds.
6. **Phantom capabilities.** Does the record design around a capability no user can reach: a node
   type, mode or path that exists only inside a library, with no console or API surface? Check the
   code first, and quote every line of the record that relies on it.
7. **Concept reversals.** Does a decision reverse a rule on a concept page or in an approved
   record? Name the rule and its recorded reason, and say whether the record answers that reason or
   only overrides it.
8. **Inconsistent defaults.** Does a user-visible default behave differently from the same thing
   elsewhere in the product (case, empty values, ordering)? Describe what the user sees.
9. **Permanent costs.** Does a decision commit the product to keeping something forever: every old
   version of a generator, a second copy of data, a compatibility path? Ask what makes the cost
   grow and what caps it.
10. **Customer-facing failure modes.** When a step fails, can data be left partly written, written
    twice, or silently skipped? What does recovery cost the customer, and does the record's safety
    claim match what other issues say?
11. **Blockers on other records.** When an approved record forbids what this one does, the choices
    are a revision of that record or an override stated in this one. Note who approved it, whether
    its epic is closed, and whether its rule reached the concept store. When the lead approved it
    and nothing downstream depends on it, an override is usually cleaner. Note any pull request
    open against this record before it is approved.
12. **Sizing.** Does the record's estimate, or the work it assigns, fit the epic's size? A split is
    an option only when part of the epic could be released first; name the stories that earlier
    release needs for its success metrics to hold.

Keep a numbered list of findings. For each, keep the record's line, the source line, and its kind:
a **departure** (the lead already decided otherwise, so it goes straight into the outcome) or an
**open choice** (the lead must decide).

# Phase 3 — Summary

Show the lead, in this order and nothing more:

1. **The verdict, in one paragraph**: what the record follows of the lead's decisions, and whether
   drift or over-specification was found.
2. **Departures**, numbered, each with the record's line and what the lead decided, where and when.
3. **Other findings**, numbered: blockers, process, sizing.
4. **The first open choice**, as Phase 4 sets it out.

# Phase 4 — Walk the choices, one per message (MANDATORY STOPS)

Put the open choices to the lead one at a time, the one with the most impact on customers first.
Ask **one choice per message**, in plain prose, not `AskUserQuestion`: a lead's answer often
reshapes an option ("(c), but with a lighter check, and defer the UI"), and a choice widget cannot
take that. Each message holds:

- **What the record decides**, with the decision or guarantee ID.
- **A concrete case**: what a user, an operator or a customer system sees, with real names from the
  epic. "Branch B fails, branches A and C have already written, and re-running writes them again",
  not "partial failure semantics".
- **Why it matters here**: the lead decision it departs from, the criterion it lacks, or its cost.
- **Two to four options**, lettered, each with its consequence. Mark one **(Recommended)** and give
  the reason in one sentence.
- **The question**, as the message's last line.

Then stop and wait. When the lead answers:

- **Record the answer as given.** When the answer reshapes an option, the next message states how
  it read the answer, item by item, so the lead can correct it, and lists what the answer removes
  from or adds to the record and the issues.
- **When the lead asks a question**, answer it from the record and its sources, then ask the same
  choice again.
- **When the lead challenges a premise** ("that capability does not exist"), check it in the code
  and the issues, quote the exact lines of the record that rely on it, say where the premise came
  from, and take the lead's ruling.
- **When the answer touches another finding**, say so, and fold it into the outcome or raise it as
  the next choice.
- **When the lead's choice has a catch**, say so before acting on it and propose the corrected
  version: "keep #679 in the core epic, because without it a failed branch reports success".

Record the answer and ask the next choice in the same message. When none are left, go to Phase 5.

# Phase 5 — Draft the outcome

The **issue changes come first**: the issues are the source of truth, so the record is revised to
match issues that already say the new thing.

1. **The issue changes** the answers imply: a new criterion on a story, a new epic or deferral stub
   (beside the epic's other stubs, with the same type, labels, project and meta block), a story
   moved between epics, a widened or retitled stub, a changed execution order on the initiative,
   an epic body that no longer lists what moved out. One line each: the issue, the change, and the
   answer it comes from. A new issue gets a placeholder (`#NEW-<slug>`) until Phase 7 files it.
2. **The record's revision.**
    - `review-comment`: draft the **review comment** in `<dir>/review-comment.md`. It opens with
      "Review of the record: please revise." and one paragraph on what the record already follows.
      Then one numbered section per finding, titled with its ID and the outcome ("D8: drop
      trimming"): the reason in one or two sentences, then exactly what to change, by ID. Name
      under the finding any pull request the outcome withdraws or changes. It ends with an **Issue
      changes** section listing part 1, so the author knows the issues already say it.
    - `revise-run`: draft no comment. The next step is `/nxs.decision-record <EPIC> --revise`, run
      after the issue changes, with the numbered list of changes as its input.
3. **Pointer comments.** When the record overrides an approved record, draft one line for the
   earlier record: which guarantee is superseded, by which decision.

Write in the house prose: short sentences, one idea each, every sentence a fact, a decision or a
consequence. Name a person by role, never by `@login`.

**Check the draft against the walk before showing it**: every recorded answer appears, nothing
appears that the lead did not decide, and every departure from Phase 3 is in it. Fix a wrong
mapping yourself (a guarantee moved to the wrong epic), and say so at the gate.

**Each new epic or unplanned epic names a feature, where features are issues.** Run
`nexus feature-issue features`. On `"off"`, skip this rule. Otherwise the new epic's feature starts
as the reviewed epic's feature issue, and the lead can change it to another listed feature. Its text
carries that number: `feature_issue: "#<N>"` in its frontmatter and, for an unplanned epic,
`- **feature issue:** #<N>` in its `## Meta`. Give its draft no `type`, so the configured epic type
applies. When no existing feature fits, file no epic for that item and say to plan it with
`/nxs.epic`: this review creates no feature.

# Phase 6 — Draft gate (MANDATORY STOP)

Show the lead:

1. The **whole comment** as it will be posted (for the lead's own record, the change list for the
   `--revise` run).
2. Any correction you made to what was discussed, and any finding left out on purpose, with the
   reason.
3. The **numbered list of every write**, in the order Phase 7 runs them: each issue created or
   edited, the review comment, each pointer comment. Each new epic shows its feature.

End with one question naming the writes: *Should I make the issue changes in steps 1–N, then post
the comments in steps N+1–M?* Write nothing until the lead says yes. On a change request, redraft
and show the gate again. When the lead declines, stop and report the draft's local path.

# Phase 7 — Apply

Run the approved writes in order. Stop at the first failure with its diagnostic.

1. **Issue changes.** File new issues first, with the type, labels, project and parent links the
   siblings already filed use. Never create an epic or an unplanned epic with `gh issue create`; the
   filing commands refuse one that names no feature. Write its files under `<dir>`, then:
   - an unplanned epic: one `STORY-*.md` work item in its own folder, filed with
     `nexus create-story <folder> $ISSUES_ARG --classification-label <epic label> --classification-type "<epic type>"`;
   - a planned epic: its draft, filed with `nexus create-epic <draft>`.

   `$ISSUES_ARG` is `--issues-repo $ISSUES_REPO`, or empty when `ISSUES_REPO` is. Read the two names
   from `nexus config resolve epic-label` and `nexus config resolve epic-type`. Then edit the existing issues, changing only what the gate listed.
   Read each issue back after its change, and confirm the parent links by listing the children of
   each parent touched.
2. **Fill in the numbers.** Replace every `#NEW-<slug>` placeholder in the comment with the filed
   number, and reword anything the gate phrased as future ("is being widened") as done. Then
   `grep -n '#NEW-' <dir>/review-comment.md` must print nothing.
3. **Post the review comment** on the record:
   `gh issue comment <record> $REPO_ARG -F <dir>/review-comment.md`.
4. **Post each pointer comment** on the earlier record it names:
   `gh issue comment <earlier-record> -R <its-repo> --body '<pointer line>'`.

# Phase 8 — Report

In the run-discipline layout:

- **Blocked on me:** what waits on the lead after this run. For someone else's record: the
  author's revision, then approval by closing the record. For the lead's own:
  `/nxs.decision-record <EPIC> --revise`. Also name any new epic that now needs its own record, and
  any team that must hear about a changed issue it owns.
- **Changed:** each issue created or edited, with its number and one line, and the link to each
  comment posted. Name what was left unwritten on purpose, such as a feature README that lists the
  epics.
- **Found:** the counts: departures, open choices walked, issue changes, and the findings the lead
  set aside.

# Usage

```
/nxs.decision-review 693    # review the decision record #693 with the lead, then draft and post the outcome
/nxs.decision-review 674    # the same, given the epic's number
```

# Constraints

- **The issues and the lead's decisions are the authority.** A record is never evidence that an
  issue is settled or should change. Only the lead's answers in this run change an issue.
- **Verify before raising** (Phase 2). A claim about another issue, a pull request or the code is
  checked there first.
- **One choice per message, in prose.** Never batch choices and never use a choice widget.
- **Recommend, do not decide.** Every choice carries a recommendation; every outcome comes from the
  lead's answer.
- **Nothing is written to GitHub before the draft gate, and the record's body never is** (Scope).
- **Issues first.** The issue changes are made and read back before the comment that refers to
  them is posted.
