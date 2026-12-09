---
name: nxs-landed-reference
description: The reference, range and refusal rules shared by every lane that records work which has already landed (/nxs.fix, /nxs.intake). Load it before resolving a provenance reference or a commit range in either lane, so a rule fixed in one lane cannot silently differ in the other.
---

# nxs-landed-reference

Two lanes record work that has already landed: `/nxs.fix` and `/nxs.intake`. Both start from one
GitHub reference and both need the same four things from it — a repository identity, a resolved
commit range, a qualified reference, and the same refusals along the way. This skill is the one
place those rules are stated. Neither lane restates them; each lane loads this skill and applies it,
substituting its own command name where a message names one.

Load this skill before Phase 1 of either lane, and apply its sections at the point each lane's own
phase numbering calls for them. Nothing here writes a file or opens an issue — every write stays in
the calling lane.

## Section A — The checkout-role gate

Resolve the checkout's role before anything else is looked up and before anything is written:

```bash
nexus close-role
```

- **single-repo** or **hub** → keep the reported `repo` identity and repo root, and continue.
- **member** → **stop and write nothing.** Report, substituting the calling lane's own command name
  for `<lane-command>`:

    ```
    <lane-command> does not run inside a member repository. The entry is drained from the hub, and
    a member's entries reach it by a migration whose unit is an epic — this lane has none. Run the
    command from the hub with a qualified reference instead:
        <lane-command> <owner>/<repo>#<n>
    ```

    This is a hard block with no migration path: a qualified reference resolves against the member
    repository, and the drain already resolves each recorded repository to its sibling checkout.
- **exit 1** → report the diagnostic verbatim and stop.

## Section B — Reference resolution

The reference is read in the grammar the concept store already uses for provenance. Three forms are
accepted:

| Form | Example | Resolves against |
| --- | --- | --- |
| bare number | `123` | the home repository |
| hash number | `#123` | the home repository |
| qualified | `acme/web-app#123` | the named repository |

Anything else — a bare word, a URL, a range with no number — is refused: a token that cannot be
followed back to a context is not legal provenance and cannot be filed at all.

1. Parse the reference into `<owner>/<repo>` (absent for the two bare forms) and `<n>`.
2. Resolve the target repository argument the way every other stage does, through the shared
   publishing resolver — never by parsing `settings.yml`:

    ```bash
    ISSUES_REPO="$(nexus config resolve epic-repo --root "<repo-root>")"
    ```

    A qualified reference overrides it; a bare reference uses it, falling back to the home
    repository when the resolver reports nothing.
3. **Determine whether the number is an issue or a pull request.** Issues and pull requests share
   one number namespace, so ask for both and take whichever answers:

    ```bash
    gh pr view <n> $REPO_ARG --json number,state,mergedAt 2>/dev/null
    gh issue view <n> $REPO_ARG --json number,state,labels 2>/dev/null
    ```

    Neither answering is a hard block: report that the reference resolves to nothing and stop.

**Provenance is always the reference the developer named.** A pull request is never substituted for
the issue it closes, and an issue is never substituted for the pull request, even when the range is
taken from that pull request. Only the *qualification* may be added, in Section D.

## Section C — Range resolution

The recorded range is what makes the entry drainable later. The drain's merge precondition tests
that the range head has reached the trunk, so a range recorded against work that has not landed
guarantees the entry fails that gate and trains the operator to waive it. **A range is never
guessed.**

Resolve it in this order — the first that applies wins:

1. **`--range <base>..<head>` was given** → use those two commits **verbatim** and do not prompt.
2. **The reference is a pull request** → it must be **merged**. An open pull request, or one closed
   without merging, is a **hard block**: stop and write nothing, reporting that this lane records a
   change that has already landed. For a merged pull request, take the range from the helper:

    ```bash
    nexus pr-worktree range --pr <ref>
    ```

    `<ref>` is the bare number `<n>` for a reference resolved against the home repository, and
    `<owner>/<repo>#<n>` for a qualified one. From a hub, a qualified reference naming a declared
    member is read in that member's checkout. The helper prints `{ range: { repo, base, head },
    checkout }` with full commit SHAs and creates no worktree. `checkout` is the path where the
    range's commits live. On a non-zero exit, report the diagnostic verbatim and stop.
3. **The reference is an issue with exactly one merged closing pull request** → take the range from
   that pull request, through the same helper. Find the closing pull requests with
   `gh issue view <n> $REPO_ARG --json closedByPullRequestsReferences` and keep only the merged
   ones.
4. **Anything else** — an issue with no merged closing pull request, or with more than one — →
   **ask the developer for the range.** Say why you are asking (which of the two cases you hit),
   and name the form: `<base>..<head>`. **Never fall back to a guessed default** such as the
   previous commit, the branch point, or `HEAD~1`: a wrong range distils the wrong pages weeks
   later and does so invisibly.

Then, in every path above:

- **Run every git command over the range in the range's checkout** — `$CHECKOUT` below, and the
  calling lane's own diff. That is the `checkout` the helper printed, or this checkout when the
  range came from `--range` or the ask-path. A hub holds none of a member's commits, so the same
  command run in the hub fails or reads nothing.
- **Normalise both ends to full commit SHAs.** `git -C "$CHECKOUT" rev-parse --verify <ref>^{commit}` on each.
  A branch name and a symbolic `HEAD` are never recorded — they mean different commits on different
  days, and the drain reads this range long after today.
- **Verify the head has reached the trunk**, before anything is written:

    ```bash
    TRUNK="$(cd "$CHECKOUT" && { git rev-parse -q --verify "$(nexus trunk)" || git rev-parse -q --verify main; })"
    git -C "$CHECKOUT" merge-base --is-ancestor <head> "$TRUNK" && echo landed || echo not-landed
    ```

    This is the same trunk resolution the drain uses, and it adds no configuration key. **not-landed
    → stop and write nothing**, reporting that the change has not reached the trunk and that
    recording it now would only fail the drain's merge precondition later.

Keep the resolved `{ repo, base, head }` and `$CHECKOUT` for the calling lane's own phases.

## Section D — Qualification

The reference written to the entry is the one the developer named. Only its **qualification** may
be added, and only in one case:

- **single-repo** → write the reference exactly as given, normalised to `#<n>`.
- **hub, qualified reference given** → write it as given: `<owner>/<repo>#<n>`.
- **hub, bare reference given** → write `<owner>/<repo>#<n>`, where `<owner>/<repo>` is resolved
  from the **recorded range's `repo`**, and `<n>` is the number the developer gave, unchanged.

    A drain running from a hub must write only the qualified form: in a hub the issue never lives in
    the drain's own repository, so a bare reference there resolves to the wrong issue. Qualifying is
    not substituting — the artifact referenced is still the one the developer named — so this does
    not weaken the rule in Section B. Deriving the qualification is preferred to refusing the bare
    form, which would only make the developer supply what you can already resolve.

## Section E — The epic-classification and collision refusals

Three kinds of entry can occupy a number, and the set is closed: **epic**, materializing at
`.nexus/tmp/epic-<n>/` and owned by `/nxs.epic`; **fix**, at `.nexus/tmp/fix-<n>/`, owned by
`/nxs.fix`; **intake**, at `.nexus/tmp/intake-<n>/`, owned by `/nxs.intake`. What an entry *is*
comes from `entry_kind:` in its `epic.md` frontmatter, never from the directory it sits under. The
epic kind is the one kind that never records it: a resolver-materialized epic entry carries no
`entry_kind` key at all, so **an absent `entry_kind` under `epic-<n>/` means epic** — the same
reading `/nxs.analyze` and `/nxs.distill` already take. Read that way, an occupied `epic-<n>/` slot
resolves to a foreign kind at E.1 item 4 and refuses there, before Section C resolves a range.

This section is applied at two points in the calling lane's own phase numbering, substituting
`<lane-command>` for the calling lane's own command name the same way Section A already does: E.1
right after Section B resolves the reference, E.2 right after Section D qualifies it.

### E.1 — Refuse an epic, and refuse a foreign-kind collision

Apply this immediately after Section B resolves the reference and before Section C resolves a
range, ahead of any refusal local to the calling lane.

1. **The reference carries the repository's declared epic classification** → **stop and write
   nothing.** Read the classification the way the resolver does — the declared mode selects either a
   label or an issue type:

    ```bash
    nexus config resolve classification --root "<repo-root>"
    nexus config resolve epic-label --root "<repo-root>"
    nexus config resolve epic-type --root "<repo-root>"
    ```

    Report:

    ```
    #<n> is an epic. An epic's reasoning reaches the concept store through its own lane —
    plan it with /nxs.epic, then /nxs.decision-record, /nxs.analyze, /nxs.close, /nxs.distill.
    ```

2. **A candidate entry occupies a slot** for a number when its own recorded reference — its
   `epic.md` frontmatter's `link` — resolves to the same **repository** as the reference being
   checked; a bare `link` resolves against the home repository Section B already resolved. A
   candidate entry whose recorded reference cannot be read at all is still treated as occupying the
   slot: a half-written entry must never let a second entry get written over it.

3. **The check covers more than the reference's own number.** For an issue, also check the numbers
   of its merged closing pull requests; for a pull request, also check the numbers of the issues it
   closes — both within the same repository as the reference being checked:

    ```bash
    gh issue view <n> $REPO_ARG --json closedByPullRequestsReferences   # issue → its closing PRs
    gh pr view <n> $REPO_ARG --json closingIssuesReferences             # PR → the issues it closes
    ```

    When this lookup fails, **degrade to checking the reference's own number alone** and report that
    the wider check could not run: this check only ever produces a refusal, so a connectivity or
    permissions failure on it must never turn a working command into a failing one.

4. **A slot occupied by a kind other than the one `<lane-command>` owns is a collision:** **stop and
   write nothing.** Report the colliding path, the kind occupying it, and the command that owns that
   kind. **A slot occupied by the kind `<lane-command>` owns is not a collision** — E.2 decides
   whether that match becomes a rewrite or a refusal.
5. **A match found through a linked number — a closing pull request or a closed issue, rather than
   the reference's own number — is always a collision, whatever kind occupies it.** Report the linked
   number and the relationship that produced it. E.2 never reconciles a match reached this way.

### E.2 — Reconcile a same-kind match into a rewrite, or refuse it

Apply this after Section D qualifies the reference, before the calling lane does anything else — no
derivation, no diff read, no developer prompt, no follow-up filing, and no approval gate.

Only a same-kind match found at the reference's own number in E.1 reaches this point — a match found
through a linked number already refused in E.1 and is never reconciled here, whatever kind occupies
it.

A same-kind match is eligible for a rewrite only when **all** of the following hold; the first one
that fails refuses instead, naming which one:

1. **The occupying directory's name and its recorded `entry_kind` agree on the kind `<lane-command>`
   owns.** A disagreement refuses: the recorded kind is authoritative, and rewriting on directory
   name alone could destroy an entry of a different kind that happens to sit at that name.
2. **The occupying entry's recorded reference is the same reference being checked**, in its qualified
   form. A same-kind entry recorded against a different reference refuses rather than rewrites: with
   directory names keyed by number alone, an unconditional rewrite could silently overwrite one
   repository's reasoning with another's, and neither lane's entries are tracked by source control to
   recover from that.
3. **Any refusal condition the calling lane states over its own kind still holds.** This section
   states none; a lane that has one applies it here (`/nxs.fix` states none; `/nxs.intake` refuses
   when the occupying entry already recorded filed deferred-scope issues).

When eligible, **say so before replacing anything**, then rewrite: at the point the lane is about to
write, replace the occupying directory's contents wholesale, deriving both files fresh exactly as a
first run would. Nothing carried over from the version it replaced survives — overwriting only the
two fixed file names does not guarantee a stray third file is gone, so the directory's contents are
replaced as a whole. Doing this at the point of writing, not the point of detection, means a run
that still refuses for some other reason, or an approval a developer later declines, never leaves
the entry destroyed with nothing written in its place.

When any condition fails, refuse: **stop and write nothing**, naming which condition failed.

## Contract

- **Deterministic pieces stay in the tools this skill calls** — `nexus close-role`,
  `nexus pr-worktree range`, `nexus config resolve` — never restated here as a parallel derivation.
  This skill owns the ordering, the refusal wording and the interactive ask-path around them, which
  is exactly the part no CLI verb can host.
- **Every rule in this file is stated once.** A lane that finds itself restating a checkout-role
  refusal, a reference form, a range-resolution order, a qualification rule, or the collision rule
  instead of loading this skill has drifted from the contract this skill exists to hold.
