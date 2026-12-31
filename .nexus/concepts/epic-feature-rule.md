---
title: "Epic Feature Rule"
aliases: ["epic names its feature", "epic with no feature", "missing feature refusal", "feature reference in another repository", "feature issue reference form"]
touches: ["filing-preflight", "epic-issue-filing", "backlog-stub", "epic-draft-filing", "filing-repeat", "multi-pr-close", "decision-review", "feature-listing", "epic-approval-gate", "issue-kind-classification", "intake-approval-gate"]
last_updated_by: "#1430"
status: active
verification: verified
---

# Epic Feature Rule

Where features are issues, an epic is filed only when it names a feature issue of the repository that holds the epics. An epic that names none is refused before anything is written to GitHub. Repositories that keep features in the docs tree are not affected.

## How It Works

An epic names its feature twice: in the draft's metadata, and in the issue text where the feature's list reads it. Both must give the same number. A feature path alone does not count for the filers.

A reference that spells out the epic repository is accepted and shortened to the plain number. A reference to another repository counts as naming no feature, and the refusal says so.

The command that files a whole draft accepts a feature name and path too, because it finds or files that feature's issue before the epic.

Close stops only when approved scope is still to be filed, and prints the text to add to the epic's body.

Epics filed without a feature before this rule are not repaired. A stopped run that had already filed such an epic finishes without its deferral stub, and names the left-out stories.

An epic that names its feature can still be missing from the list: a split's stubs when epics and stories live in two repositories, or an epic whose issue type the list does not match.

## Key Invariants

1. One epic without a feature refuses its whole batch, and every such item is named.
2. A story, task, initiative or feature is never refused for a missing feature, and costs no extra read.
3. This rule judges a plain reference without a GitHub call; the filers still read the named issue to confirm it is a feature. A spelled-out one that cannot be compared is refused.
4. Close creates nothing when it stops for a missing feature, and never edits the epic's body.
5. Both filers apply the rule before their first write; the batch filer also applies it in a rehearsal.
6. The filers never add a missing feature to approved text; they only shorten a reference.

## Integration Points

- [filing-preflight](filing-preflight.md) — the batch filer applies this rule before any label is established, and refuses the whole batch.
- [epic-issue-filing](epic-issue-filing.md) — the single-issue filer applies this rule to a new epic and to a promoted stub.
- [backlog-stub](backlog-stub.md) — every stub is an epic under this rule, because it carries the unplanned label.
- [epic-draft-filing](epic-draft-filing.md) — asks for the missing feature before any asset is published or feature issue filed.
- [filing-repeat](filing-repeat.md) — finishes a run whose epic was filed without a feature, and files no stub for the left-out stories.
- [multi-pr-close](multi-pr-close.md) — close stops before it opens a worktree when scope is still to be filed for an epic with no feature.
- [decision-review](decision-review.md) — files its new epics through the filers, so this refusal covers them.
- [feature-listing](feature-listing.md) — reads the same number in the same places, so an accepted epic names its feature where the list looks.
- [epic-approval-gate](epic-approval-gate.md) — asks for the feature before approval, so the lead does not approve a draft that is then refused.
- [issue-kind-classification](issue-kind-classification.md) — states which work items the filers treat as epics.
- [intake-approval-gate](intake-approval-gate.md) — shows a follow-up with no feature as not filed, so the batch it approves passes this rule.

## Decision Log

### 2026-12-31 — #1430 — One rule in both filers refuses an epic that names no feature

One hub had 25 of 158 epics with no feature, and each had to be placed by hand. Every path that files an epic goes through one of the two filers, so one rule there covers close, intake and the decision review. The text must carry the number because the feature's list reads only the text. Another repository counts as none because the list and planning read a plain number against the epic repository. Close stops before writing, and its remedy gives a whole block when the epic was filed by hand and has none. Two gaps in the list are left to #1434 and #1436. Refuted alternative: have the filer add the missing line itself. The batch would not be refused, but the filer would change text the lead approved. Also refuted: teach the list and planning to read other repositories, which would give each reader a second repository to look in.
