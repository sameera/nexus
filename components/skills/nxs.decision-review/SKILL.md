---
name: nxs.decision-review
description: Review one epic's decision record with the lead before it is approved, one open choice at a time. Treats the epic, its stories and the lead's own decisions as the authority, and checks the record against them for drift (an item the lead turned down that comes back), over-specification (a mechanism no criterion asks for), guarantees no acceptance criterion backs, ownership calls the record made for the lead, obligations handed to issues that do not carry them, designs around capabilities no user can reach, concept reversals, inconsistent defaults, permanent costs, customer-facing failure modes, blockers on other records, and sizing. Verifies every finding against its source, then puts each open choice to the lead in plain prose with a concrete case, options and a recommendation, one per message. Drafts the outcome issues-first — the issue changes the answers imply, then a review comment asking the record's author to revise, or a `/nxs.decision-record --revise` run when the record is the lead's own — and writes nothing until the lead approves the draft. Never edits the record's body and never opens or closes the record. Invoke as `/nxs.decision-review <epic-or-record-number>`.
---

# nxs.decision-review

Review a decision record the way a lead reviews it in person: read what the epic and the lead
actually decided, take the record apart against that, and talk each open choice through with the
lead one at a time. The record is work in progress. The epic, its stories, their acceptance
criteria and the lead's decisions are the authority, and the record follows them, never the other
way round.

Three things go wrong in a record, and this review exists to catch them:

- **Drift.** Something the lead turned down, or never adopted, comes back as a design decision, a
  guarantee or a release condition.
- **Over-specification.** The record adds mechanism, limits, refusals or obligations that no
  criterion, metric or story asks for. Each one costs build time, adds a way to fail, or both.
- **Choices nobody weighed.** The record settles a question with product impact (a default, a
  failure mode, an owner, a reversal of an earlier rule) that the lead never saw.

**Finish line:** the issue changes the lead approved are made and read back, and the review
comment is posted on the record (or, for the lead's own record, the `--revise` run is named), with
the Phase 8 report; or the drafted outcome, unwritten, when the lead chose not to write it; or a
refusal that names what is missing.

**Gates:** each choice in Phase 4, and the draft gate in Phase 6.

Load the `nxs-run-discipline` skill at the start. It governs when this run stops and the layout of
the completion report. Load the `nxs-issue-reference` skill before writing any issue number into a
comment, an issue body or the report.

# User Input

```text
$ARGUMENTS
```

`$ARGUMENTS` is the epic's issue number or its decision record's: `674`, `#674`, `693` or `#693`.
The resolver takes a bare number only. With no number, or with a pull request reference, a story
number, a path or `owner/repo#N`, stop and ask for the epic's or the record's issue number.

# Scope

A run reads GitHub, the workspace's checkouts and the concept store. Its working files go under the
gitignored `.nexus/tmp/decision-review/`. Nothing is written to GitHub before the draft gate in
Phase 6. After that gate it writes only what the lead approved there: the issue changes (new
issues, edited issue bodies and titles, parent links), the review comment on the record, and a
pointer comment on any earlier record this record overrides. It never edits the record's body, and
it never reopens or closes the record. A revision of the record belongs to its author, or to
`/nxs.decision-record --revise` when the lead wrote it. It changes no code and merges, closes or
comments on no pull request.

# Phase 0 — Resolve the epic, the record and the repositories

1. **Materialize the epic.** Run the resolver; it is the one producer of the epic every stage reads:

    ```bash
    nexus epic-resolve --epic <N>
    ```

    When it succeeds, keep `outPath` (the materialized `epic.md`), `targetRoot`, `issuesRepo` and
    `record` (`{ number, state }` or `null`).

    When it reports that `<N>` is not an epic, `<N>` may be the record. Read `<N>`'s parent issue
    in the issues repository (`nexus config resolve epic-repo`), run the resolver on the parent,
    and check that the parent's `record.number` is `<N>`. When it is not, or `<N>` has no parent,
    report the resolver's diagnostic verbatim and stop.

2. **Refuse without a record.** When `record` is `null`, stop: *epic #N has no decision record;
   run `/nxs.decision-record N` first. There is nothing to review.* Write nothing.

3. **Resolve the issues repository.** Take it from the resolver's `issuesRepo`, never again from
   configuration, so the record's number and its repository come from one source.

    ```bash
    ISSUES_REPO="<issuesRepo, or empty when it is null>"
    REPO_ARG=""; [ -n "$ISSUES_REPO" ] && REPO_ARG="-R $ISSUES_REPO"
    ```

    **Every `gh` call below carries `$REPO_ARG`** when it reads or writes the issues repository.

4. **Note the record's state and author.**

    ```bash
    nexus record-digest --issue <RECORD> ${ISSUES_REPO:+--repo $ISSUES_REPO}
    gh issue view <RECORD> $REPO_ARG --json author --jq .author.login
    gh api user --jq .login
    ```

    Keep `state` as `RECORD_STATE` and the record's author as `RECORD_AUTHOR`. `open` means the
    record is still under review. `closed` as approved means the outcome is a revision request on
    an approved record; say so in the summary. Closed as *not planned* means withdrawn: say so and
    stop. When `RECORD_AUTHOR` is the lead's own login, the outcome is a `--revise` run, not a
    comment (Phase 5).

5. **Find the code.** Run `nexus workspace status`. A finding about what exists in the product
   (Phase 2) is checked in these checkouts. Pull nothing and switch no branch.

# Phase 1 — Read the sources, in order of authority

Read all of them before judging anything. The order says which wins when two disagree.

1. **The lead's decisions.** What the lead decided while the epic was planned and scoped: which
   proposals they took, trimmed or turned down, and why. Look in the epic's and its stories'
   comments, the parent initiative and its comments, the deferral stubs filed beside the epic, and
   any decision this session or the project's memory holds. When the record's history suggests a
   decision you cannot find written down (an engineer's proposal the record keeps quoting, a
   dropped feature it still designs for), ask the lead before treating it as settled either way.
2. **The epic and its stories**, as `epic.md` carries them now: description, success metrics,
   smallest usable version, assumptions, out of scope, and every acceptance criterion in its live
   wording.
3. **The parent initiative and the epic's siblings**: the initiative's execution order, the other
   epics under it, and every deferral stub. A sibling epic often owns work the record assigns.
4. **The decision record**, its body and every comment, as fetched from GitHub:

    ```bash
    gh issue view <RECORD> $REPO_ARG --json body,comments
    ```

    Write the body to `<targetRoot>/.nexus/tmp/decision-review/record-body.md`. Read the comments
    for revisions the author already made; review the record as it stands now.
5. **Every issue the record cites**, in any repository: approved records it depends on or
   overrides, the issues it hands work or a release condition to, the stubs it defers to, and the
   pull requests it names. Read what each one actually says. A claim the record makes about another
   issue is a finding until that issue confirms it.
6. **The concept pages** the epic lists, and the record's concept-store changes against them.
7. **The code**, only to answer a question a finding raises: whether a capability exists for users
   or only inside a library, whether a named pull request is open or merged.

# Phase 2 — Dissect the record

Go through the record item by item: every decision, guarantee, risk, approval-brief line and
concept-store change. For each, ask the questions below. **Verify every finding against its source
before raising it**: quote the record's line and the line of the issue, code or page it conflicts
with. A finding you cannot verify is dropped or turned into a question for the lead, never
asserted.

1. **Drift.** Does an item the lead turned down, trimmed or never adopted come back? This
   includes an engineer's proposal the lead declined that returns as a decision, numbers the lead
   called invented that return as limits, and a release task the lead dropped as a criterion
   that returns as a risk.
2. **Over-specification.** Does the record add a mechanism, optimisation, limit or refusal that
   no criterion, metric or story asks for? Name what it costs (build time, fragile code, new ways to
   fail, new refusals), what it saves, whether anyone measured the saving, and the simplest
   alternative that is always correct.
3. **Unbacked guarantees.** Does a guarantee have no acceptance criterion behind it? A guarantee
   binds the build, so either a criterion is added or the guarantee goes.
4. **Ownership calls.** Does the record assign work to another epic or team (a route, a story, a
   release task) when the lead never decided who builds it?
5. **Obligations handed to other issues.** When the record says another issue carries something
   ("a condition of release, carried by #X"), does the cited issue say it? If not, the record
   created an obligation nobody holds.
6. **Phantom capabilities.** Does the record design around a capability no user can reach: a node
   type, mode or path that exists only inside a library, with no console or API surface? Check the
   code before raising it, and quote every line of the record that relies on it.
7. **Concept reversals.** Does a decision reverse a rule on a concept page or in an approved
   record? Name the rule, its recorded reason, and whether the record answers that reason or only
   overrides it.
8. **Inconsistent defaults.** Does a user-visible default behave differently from the same thing
   elsewhere in the product (case, empty values, ordering)? Describe what the user sees.
9. **Permanent costs.** Does a decision commit the product to keeping something forever: every
   old version of a generator, a second copy of data that must stay consistent, a compatibility
   path? Ask what makes the cost grow and what caps it.
10. **Customer-facing failure modes.** When a step fails, can data be left partly written,
    written twice, or silently skipped? What does recovery cost the customer, and does the record's
    claim about safety match what other issues say?
11. **Blockers on other records.** When an approved record forbids what this one does, the
    choices are a revision of that record or an override stated in this one. Note who approved the
    earlier record, whether its epic is closed, and whether its rule reached the concept store;
    when the lead approved it and nothing downstream depends on it, an override is usually the
    cleaner route. Note any pull request open against this record before it is approved.
12. **Sizing.** Does the record's own estimate, or the work it assigns, fit the epic's size?
    When it does not, a split is an option only when part of the epic could be released first; say
    which stories the earlier release would need for its success metrics to hold.

Keep a numbered list of findings. For each, keep the record's line, the source line, and whether it
is a **departure** (the lead already decided otherwise: no question needed, it goes straight into
the outcome) or an **open choice** (the lead must decide).

# Phase 3 — Summary

Show the lead, in this order and nothing more:

1. **The verdict, in one paragraph**: what the record follows of the lead's decisions, and
   whether drift or over-specification was found.
2. **Departures from what the lead decided**, numbered, each with the record's line and what the
   lead decided, where and when.
3. **Other issues**, numbered: blockers, process, sizing.
4. **The first open choice**, as Phase 4 sets it out.

# Phase 4 — Walk the choices, one per message (MANDATORY STOPS)

Put the open choices to the lead one at a time, the one with the most impact on customers first.
Ask **one choice per message**, in plain prose, not `AskUserQuestion`: a lead's answer often
reshapes an option ("(c), but with a lighter check, and defer the UI"), and a choice widget cannot
take that. Each message holds:

- **What the record decides**, with the decision or guarantee ID.
- **A concrete case**: what a user, an operator or a customer system sees when it happens, with
  real names from the epic. "Branch B fails, branches A and C have already written, and re-running
  writes them again", not "partial failure semantics".
- **Why it matters here**: the lead decision it departs from, the criterion it lacks, or the cost
  it carries.
- **Two to four options**, lettered, each with its consequence, the recommended one marked
  **(Recommended)** with the reason in one sentence.
- **The question**, as the message's last line.

Then stop and wait. When the lead answers:

- **Record the answer as given.** When the answer reshapes an option, the next message states how
  it read the answer, item by item, so the lead can correct it, and lists what the answer removes or
  adds in the record and the issues.
- **When the lead asks a question** ("what are examples of X?"), answer it from the record and
  its sources, then ask the same choice again.
- **When the lead challenges a premise** ("that capability does not exist"), check it in the code
  and the issues, quote the exact lines of the record that rely on it, say where the record's
  premise came from, and take the lead's ruling.
- **When the answer touches another finding** (a choice to split the epic changes what the release
  gate must refuse), say so, and fold it into the outcome or raise it as the next choice.
- **When the lead's choice has a catch you missed**, say so before acting on it and propose the
  corrected version: "keep #679 in the core epic, because without it a failed branch reports
  success".

Carry every recorded answer forward. Move to the next choice in the same message that records the
answer. When none are left, go to Phase 5.

# Phase 5 — Draft the outcome

The outcome has two parts, and the **issue changes come first**: the issues are the source of
truth, so the record is revised to match issues that already say the new thing.

1. **The issue changes** the answers imply: a new criterion on a story, a new epic or deferral
   stub (filed beside the epic's other stubs, with the same type, labels, project and meta block),
   a story moved between epics, a widened or retitled stub, a changed execution order on the
   initiative, an epic body that no longer lists what moved out. List each as one line: the issue,
   the change, and the answer it comes from. A new issue gets a placeholder (`#NEW-<slug>`) until
   Phase 7 files it.
2. **The record's revision.**
    - When `RECORD_AUTHOR` is not the lead, draft the **review comment** to post on the record. It
      opens with "Review of the record: please revise." and one paragraph on what the record
      already follows. Then one numbered section per finding, titled with its ID and the outcome
      ("D8: drop trimming"), saying the reason in one or two sentences and then exactly what to
      change, by ID. Pull requests that the outcome withdraws or changes are named under the
      finding. It ends with an **Issue changes** section listing part 1, so the author knows the
      issues already say it.
    - When `RECORD_AUTHOR` is the lead, draft no comment: the next step is
      `/nxs.decision-record <EPIC> --revise`, run after the issue changes, with the numbered list
      of changes as its input.
3. **Pointer comments.** When the record overrides an approved record, draft one line for the
   earlier record: which guarantee is superseded, by which decision.

Write the comment to `<targetRoot>/.nexus/tmp/decision-review/review-comment.md`. Write it in the
house prose: short sentences, one idea each, concrete, and every sentence a fact, a decision or a
consequence. Mention a person only by role, never by `@login`.

Check the draft against the walk before showing it: every recorded answer appears, nothing appears
that the lead did not decide, and each departure from Phase 3 is in it. Correct the draft yourself
where a mapping was wrong (a guarantee moved to the wrong epic), and say so at the gate.

# Phase 6 — Draft gate (MANDATORY STOP)

Show the lead:

1. The **whole comment** as it will be posted (or, for the lead's own record, the change list for
   the `--revise` run).
2. Any correction you made to what was discussed, and any finding left out on purpose, with the
   reason.
3. The **numbered list of every write**, in the order Phase 7 runs them: each issue created or
   edited, the review comment, each pointer comment.

End with one question naming the writes: *Should I make the issue changes in steps 1–N, then post
the comments in steps N+1–M?* Write nothing until the lead says yes. On a change request, redraft
and show the gate again. When the lead declines, stop and report the draft's local path.

# Phase 7 — Apply

Run the approved writes in order, and stop at the first failure with its diagnostic.

1. **Issue changes.** File new issues first, using the repository's own classification for type,
   labels, project and parent links, matching the siblings already filed. Then edit the existing
   issues. Change only what the gate listed. Read each issue back after its change, and confirm the
   parent links by listing the children of each parent touched.
2. **Fill in the numbers.** Replace every `#NEW-<slug>` placeholder in the comment with the filed
   number, and reword anything the gate phrased as future ("is being widened") as done. Check that
   no placeholder is left.
3. **Post the review comment** on the record with `gh issue comment <RECORD> $REPO_ARG -F <file>`.
4. **Post each pointer comment** on the earlier record it names.

# Phase 8 — Report

In the run-discipline layout:

- **Blocked on me:** what waits on the lead after this run. For someone else's record: the
  author's revision, then approval by closing the record. For the lead's own:
  `/nxs.decision-record <EPIC> --revise`. Also name any new epic that now needs its own record,
  and any team that must hear about a changed issue it owns.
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
- **Verify before raising.** Every finding quotes the record and the source it conflicts with. A
  claim about another issue, a pull request or the code is checked there first.
- **One choice per message, in prose.** Never batch choices into one question and never use a
  choice widget for them.
- **Recommend, do not decide.** Every choice carries a recommendation, and every outcome comes from
  the lead's answer.
- **Nothing is written to GitHub before the draft gate.** Working files go under the gitignored
  `.nexus/tmp/decision-review/` only.
- **The record's body is never edited, and the record is never reopened or closed.** The author
  revises it, or `/nxs.decision-record --revise` does when the lead wrote it.
- **Issues first.** The issue changes are made and read back before the comment that refers to
  them is posted.
