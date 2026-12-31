---
title: "Filing Preflight"
aliases: ["filing preflight", "batch legality check", "stub parent check", "parent check", "label establishment"]
touches: ["resumable-batch-filing", "backlog-stub", "initiative", "issue-kind-classification", "publishing-config-resolution", "epic-feature-rule"]
last_updated_by: "#1430"
status: active
verification: verified
---

# Filing Preflight

The filing preflight proves a batch of work items legal, and makes every label it will apply exist, before the batch files any issue. A refusal names the offending item and files none of the batch. A bad work item then costs a corrected file rather than a half-filed repository.

## How It Works

The target folder must resolve inside the run's root. No item marked unplanned may ask for a parent other than an issue declared an initiative. Any other parent refuses the whole batch: an epic, a story, a record, an unmarked issue, or a number that does not resolve.

The parent check reads the parent's kind from GitHub through the shared kind rule. It reads only when an unplanned item names a parent, and only once per distinct parent. A rehearsal makes the same check, so it never previews a batch the real run would refuse.

The folder is checked before publishing configuration is resolved. The parent check and the feature check read that configuration, and both run before any label is established, so a refused batch changes nothing.

## Key Invariants

1. No issue exists until the batch is proved legal: the folder resolves inside the run's root, no unplanned item names a parent that is not declared an initiative, and, where features are issues, every epic names a feature issue of the epic repository, in its body too.
2. Every label the run will apply exists before the first issue; one that can neither be found nor created ends the run having created nothing.
3. A batch in which no unplanned item names a parent makes no read from GitHub for the parent check.
4. A rehearsal applies the same parent check and feature check as the real run.

## Integration Points

- [resumable-batch-filing](resumable-batch-filing.md) — the batch this check runs ahead of, split from that page.
- [backlog-stub](backlog-stub.md) — the stub whose parent this check limits to an initiative, so no stub lands under an epic.
- [initiative](initiative.md) — the only parent this check allows a stub.
- [issue-kind-classification](issue-kind-classification.md) — the rule this check reads to decide whether a named parent is an initiative.
- [publishing-config-resolution](publishing-config-resolution.md) — supplies the unplanned label, the initiative marker and every label this check establishes.
- [epic-feature-rule](epic-feature-rule.md) — the feature check this preflight applies to every epic in the batch.

## Decision Log

### 2026-10-10 — #705 — split from resumable-batch-filing, and a stub may name an initiative as its parent

This page was split from resumable-batch-filing when that page passed the word cap. It holds what the filer checks and prepares before anything exists, and resumable-batch-filing keeps the ledger and the passes that follow. The epic that forced the split also narrowed the check. It used to refuse any stub that named a parent. It now refuses a stub whose parent is not declared an initiative. An initiative sits above the epic, and close never reads an epic's parent, so a stub under one cannot block a close. The check reads the parent's kind through the same rule the epic resolver uses, so filing and reading cannot disagree about the same issue. A rehearsal makes the same read, because a rehearsal that previews a batch the real run refuses is misleading. Refuted alternative: skip the parent check on a rehearsal, so a rehearsal still contacts nothing. It lost because the old refusal applied to a rehearsal too.

### 2026-12-31 — #1430 — The preflight also checks that every epic names its feature

A batch could file an epic that no feature lists. The check runs first, because a missing reference is told from the settings and the item alone, with no GitHub call. This page also said that every legality check runs before configuration is resolved. That holds only for the folder check. A batch half filed before this change is refused until each epic in it names a feature. Refuted alternative: have the filer add the missing line. It would change text the lead approved.
