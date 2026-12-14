---
title: "Intake Approval Gate"
aliases: ["intake gate", "intake checkpoint", "settled feature", "intake follow-up filing", "which feature a landed change belongs to"]
touches: ["intake-lane", "backlog-stub", "feature-listing", "landed-change-record"]
last_updated_by: "#1192"
status: active
verification: verified
---

# Intake Approval Gate

The intake approval gate is the one stop where the lead approves what a landed change records. The lead sees each decision's source, the follow-ups to be filed and the change's feature. Approval files the kept follow-ups and writes the entry.

## How It Works

The gate settles the feature without a second stop. When the pull request identifies exactly one existing feature, the gate states it with its source, and the lead can correct it. When it identifies several, the gate offers those. When it identifies none, or the listing fails, the lead names one or leaves it empty.

With features as issues, a feature is identified when exactly one issue the pull request links is a listed feature. In the docs tree, the description or a linked issue must name the feature's folder or exact name. A typed name that matches no feature is kept as typed and said to match none.

Each kept follow-up names the settled feature as an epic stub does, so planning does not ask again.

## Key Invariants

1. Every drafted decision is attributed to its source — body, review thread, commit message, or the lead — so third-party reasoning is approved knowingly.
2. Filing kept follow-ups as epic stubs is the lane's only irreversible act, done only after approval.
3. Pull request text only selects among existing features. The feature written comes from its own record or from the lead, never from the diff.
4. An empty feature answer never blocks approval, and then no feature is recorded anywhere.

## Integration Points

- [intake-lane](intake-lane.md) — the lane whose draft this gate approves before anything is written.
- [backlog-stub](backlog-stub.md) — where the pull request's kept follow-ups land, filed through the same batch path a close already uses.
- [feature-listing](feature-listing.md) — names the existing features to select from when features are issues.
- [landed-change-record](landed-change-record.md) — records the change on the feature settled here.

## Decision Log

### 2026-12-14 — #1192 — Split from intake-lane, and the gate settles the feature

Split from intake-lane, which was at its word cap. The drain records a landed change on its feature, but the lane named one only when the pull request happened to, and never asked. The feature is settled at the gate the lead already stops at, so there is no second stop. This relaxes the earlier rule that the lane asks only about unexplained decisions. Both landed lanes share one rule for finding a feature among linked issues. Follow-ups carry the feature in the form planning already reads. A later fix writes a follow-up's feature issue as a bare number, because the stub readers rejected the qualified form. Refuted alternative: infer the feature from the changed files or the topic of the diff. It would find a feature far more often, but the gate would present a guess as a fact.
