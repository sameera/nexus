---
title: "Close Over Several Pull Requests"
aliases: ["multi-pull-request close", "epic-wide close", "merge gate", "story pull-request set", "range list", "one entry per pull request", "storyless story waiver", "trunk head verification"]
touches: ["pr-driven-flow", "pr-worktree", "durable-close-record", "distiller", "range-entry-diff", "remote-identity-normalization", "shipped-ledger", "epic-feature-rule"]
last_updated_by: "#1430"
status: active
verification: verified
---

# Close Over Several Pull Requests

A close is addressed at the epic rather than at one pull request, so an epic whose stories shipped as several pull requests closes in one run. The pull requests come from the epic's own records, each already merged, each carrying its own merge-anchored range entry.

## How It Works

Merge state and the range come from the epic's own records, so a close never needs a copy of the repository the code merged in. A story with no record, and a recorded merge commit the platform no longer reports, are each a hard block naming what failed, with no waiver. The record axis keeps its own.

A closed story with no pull request of its own also stops the run, and the lead is offered a waiver for that story. Taking the waiver writes the durable marker onto the story issue, after the closure checkpoint, alongside the other writes to GitHub.

No range is derived here: each was stamped by the run that held the merged code, and the close stamps that list verbatim. Trunk verification narrows to the repository the branch is cut in; where no record names it, the branch is cut there anyway. Nothing gathers the engineers' notes, because every story branch committed into the same epic-keyed path before the cut.

## Key Invariants

1. A story with no record is a hard block naming it; a recorded merge commit the platform no longer reports is a hard block naming that pull request. Neither takes a waiver.
2. The pull-request set comes from the epic's records, never from branch names, timelines, searches or a published review.
3. A story that shipped inside a sibling's pull request passes only on the lead's explicit waiver. The waiver writes the durable marker after the checkpoint, and the close record names the story and its date.
4. One range entry is stamped per pull request, never collapsed per repository.
5. A refusal on any single entry stops the close before a branch is cut, a file is written, or an issue is touched.
6. A commit that reached the trunk outside a story pull request is not in the recorded range.
7. Every gate completes before a working tree exists. The branch is cut from a trunk verified to hold every stamped head that names its repository; elsewhere the merge-commit check stands in.

## Integration Points

- [pr-driven-flow](pr-driven-flow.md) — the single-pull-request post-merge flow this generalizes. One pull request is now the one-entry case of the same close.
- [pr-worktree](pr-worktree.md) — the worktree now opened once for the whole epic, and only after every gate and every range derivation has passed.
- [durable-close-record](durable-close-record.md) — carries the list-shaped range and every waived story with its date onto the epic issue.
- [distiller](distiller.md) — reads the stamped list later, through the range-entry-diff reader.
- [range-entry-diff](range-entry-diff.md) — the reader that turns this stamped list into one change set per pull request; it replaced the interim refusal this close shipped alongside.

- [remote-identity-normalization](remote-identity-normalization.md) — canonicalizes the repository identity each stamped range entry carries.
- [shipped-ledger](shipped-ledger.md) — supplies this close's merge state and its whole range list, already stamped.
- [epic-feature-rule](epic-feature-rule.md) — stops this close before a worktree exists when scope is still to be filed and the epic names no feature.

## Decision Log

### 2026-09-10 — #213 — Close is addressed at the epic, and every gate runs before any worktree exists

A pull request was only ever a proxy for the epic when there was exactly one of them. Making the single-pull-request close the one-pull-request case of a single flow is what stops a second close mechanism appearing beside the first. The order inverted at the same time, because with several pull requests the coupling between opening the worktree and obtaining the range has no meaning, and keeping it would create and abandon a checkout on every refused close. Refuted alternative: a separate flag for the multi-pull-request case, leaving the single-pull-request flag untouched. That keeps the working path from regressing, but two flags mean two flows, and the flow that runs less often is the one whose gate, range stamp and artifact placement drift silently.

### 2026-09-10 — #214 — Reciprocal link from range-entry-diff

Mechanical reciprocity fan-out: the range-entry-diff page names this close as the writer of the stamped list it reads, and its reader retires the interim refusal this close shipped alongside. Nothing this page already asserted has changed.

### 2026-09-11 — #215 — Reciprocal links: range stamping lands here alone

Mechanical reciprocity fan-out, both directions in one entry. The page that used to own range stamping is retired, so that edge is removed, and this page's own invariant on one entry per pull request is now the store's only statement of the stamped shape. The rule that canonicalizes a repository identity correspondingly records its edge against this close, because this is what stamps the range those identities sit in. Nothing about the stamping itself changed here.

### 2026-09-14 — #628 — The trunk this close verifies is the canonical repository's, and the stale-trunk remedy names the remote that fixes it

The gate that verifies the trunk holds every stamped head now resolves that trunk from the repository the work is contributed to, not from the lead's own copy. A lead working from a fork has a local trunk that tracks the fork, and that trunk can be far behind the merges this close is verifying. Verifying against it would report a stamped head as missing when the head had in fact landed, so the close would refuse an epic that was fully merged.

The refusal that reports a stale trunk also names the remote the lead must fetch from, and that name is now the remote actually being read. A remedy naming the wrong remote would send the lead to fetch a repository that can never bring their trunk up to date, and the resulting second failure would read as a defect in the gate rather than as a stale checkout.

### 2026-09-22 — #769 — Merge state and the range are read from the epic's records, not asked of the platform

Asking the platform for merge state gave a wrong answer whenever the question went to the wrong
repository, and an epic whose stories merged elsewhere read as unmerged and ended in a waiver. The
records on the epic issue settle it instead: a record exists only because a gate run saw the merge,
so merge state is not a question any more, and the range came stamped from that same run. What is
left to ask is whether the platform still reports that merge commit, which needs no copy of the
repository and is a hard block rather than a waiver, because a moved merge commit means the
recorded range describes commits that are not on the trunk. Trunk verification narrows with it:
the close can only verify ancestry where it holds a copy, so it verifies the repository it cuts
the branch in and accepts the merge-commit check elsewhere. That is weaker than ancestry and
honestly weaker. Refuted alternative: refuse to close an epic carrying records from a repository
the lead does not hold. It preserves the old invariant exactly, and it reinstates the requirement
this declined — the lead's only remedy would be cloning repositories they have no reason to hold.

Mechanical reciprocity fan-out: the shipped ledger names this close as the reader that takes merge
state and the close range from its records, so a reader arriving at either page learns which side
writes the fact and which side spends it.

### 2026-10-04 — #829 — Reciprocal link removed: aggregated-epic-receipt retired

Mechanical reciprocity fan-out: the epic-wide receipt is retired, so the edge is removed. This close already reads its pull-request set from the epic's records. It still derives a receipt from those records once, writing no file, to notice a story that shipped inside a sibling's pull request, and the storyless-story waiver this page states is unchanged.

### 2026-10-10 — #907 — The close command takes the epic's number, and a pull request is only a way to find it

The close was already addressed at the epic, but the command still asked for one pull request and used it only to find that epic. When an epic is made up of several pull requests, forcing the lead to pick one of them is confusing, because whichever one they pick, the close covers them all. The command now takes the epic's issue number directly. A pull request may still be given as a shortcut, in any of the forms the conformance stage accepts, and the command finds its epic and then runs exactly as it does for the number. Refuted alternative: keep the pull request as the only argument and teach it to read a pull request named in another repository. That repairs the failure for a member repository's pull request, but it still makes the lead choose one pull request to stand for the whole epic.

### 2026-12-31 — #1430 — Reciprocal link from epic-feature-rule

Mechanical reciprocity fan-out. Stops this close before a worktree exists when scope is still to be filed and the epic names no feature. Nothing this page already states has changed.
