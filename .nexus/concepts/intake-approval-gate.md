---
title: "Intake Approval Gate"
aliases: ["intake gate", "intake checkpoint", "settled feature", "intake follow-up filing", "which feature a landed change belongs to"]
touches: ["intake-lane", "backlog-stub", "feature-listing", "landed-change-record", "epic-feature-rule", "saved-intake"]
last_updated_by: "#1430"
status: active
verification: verified
---

# Intake Approval Gate

The intake approval gate is the one stop where the lead approves what a landed change records. The lead sees each decision's source, the follow-ups to be filed and the change's feature. Approval files the kept follow-ups as the gate last showed them and writes the entry.

## How It Works

The gate settles the change's feature and each follow-up's without a second stop. When the pull request identifies exactly one existing feature, the gate states it with its source, and the lead can correct it. When it identifies several, the gate offers those. When it identifies none, or the listing fails, the lead names one or leaves it empty.

With features as issues, a feature is identified when exactly one issue the pull request links is a listed feature. In the docs tree, the description or a linked issue must name the feature's folder or exact name. A name typed for the change that matches no feature is kept as typed and said to match none.

Where features are issues, each kept follow-up starts under the change's feature, and the lead can give it another feature or name a new one. Each filed follow-up names its own feature as an epic stub does, so planning does not ask again. In the docs tree, every follow-up names the change's feature.

## Key Invariants

1. Every drafted decision is attributed to its source — body, review thread, commit message, or the lead — so third-party reasoning is approved knowingly.
2. Filing kept follow-ups as epic stubs, and a feature issue for each new feature the lead named, is the lane's only irreversible act, done only after approval.
3. Pull request text only selects among existing features. The feature written comes from its own record or from the lead, never from the diff.
4. An empty feature for the landed change never blocks approval, and the change is then recorded with no feature. Where features are issues, a follow-up is filed only when it names a feature; otherwise the gate shows why not.
5. Only the lead names a follow-up's new feature. It is looked up before approval and filed before any follow-up.
6. Where features are issues, follow-ups and new features are filed in the epic repository.
7. After a change to a follow-up the gate is shown again, and approval covers only what was last shown.

## Integration Points

- [intake-lane](intake-lane.md) — the lane whose draft this gate approves before anything is written.
- [backlog-stub](backlog-stub.md) — where the pull request's kept follow-ups land, filed through the same batch path a close already uses.
- [feature-listing](feature-listing.md) — names the existing features to select from when features are issues.
- [landed-change-record](landed-change-record.md) — records the change on the feature settled here.
- [epic-feature-rule](epic-feature-rule.md) — the refusal behind a follow-up shown as not filed for want of a feature.
- [saved-intake](saved-intake.md) — keeps what this gate approved until the entry is written, and shows it here again on a repeat.

## Decision Log

### 2026-12-14 — #1192 — Split from intake-lane, and the gate settles the feature

Split from intake-lane, which was at its word cap. The drain records a landed change on its feature, but the lane named one only when the pull request happened to, and never asked. The feature is settled at the gate the lead already stops at, so there is no second stop. This relaxes the earlier rule that the lane asks only about unexplained decisions. Both landed lanes share one rule for finding a feature among linked issues. Follow-ups carry the feature in the form planning already reads. A later fix writes a follow-up's feature issue as a bare number, because the stub readers rejected the qualified form. Refuted alternative: infer the feature from the changed files or the topic of the diff. It would find a feature far more often, but the gate would present a guess as a fact.

### 2026-12-31 — #1430 — Each follow-up settles its own feature at the one gate

One answer used to cover every follow-up, even when they belonged to different features, and 17 of one hub's 25 epics with no feature came from intake. Most follow-ups belong to the change's own feature, so each starts there. The gate is shown again after a change because filing is irreversible, and a correction to the change's feature can move lines the lead has not seen. A new feature is checked before approval so that a refusal does not follow it. Follow-ups go to the epic repository because a feature's list is read only there. A name typed at a follow-up line that matches no feature is taken as a new one, and the repeated gate shows a typing mistake. Refuted alternative: ask one question per follow-up. Each answer would be a plain choice, but the lead would answer many prompts to change one line, so all changes are typed in one answer.
