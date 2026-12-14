---
title: "Landed Change Record"
aliases: ["landed change on a feature", "feature change line", "feature change comment", "feature recorder", "changes outside planned epics"]
touches: ["distiller", "distillation-pr-riders", "intake-approval-gate", "fix-lane", "feature-listing"]
last_updated_by: "#1192"
status: active
verification: verified
---

# Landed Change Record

A drain records each fix or intake change on the feature its entry names. A lead reading a feature then sees the changes that landed without a planned epic. The record goes where the repository already shows its features: the feature page, or the feature issue.

## How It Works

One deterministic step finds the feature, checks for a repeat and writes. Each record holds the change's title as code text and a link to the reference the entry recorded, written as owner, repository and number.

In the docs tree, the step adds a line under the page's list of changes, and the line rides the distillation pull request. With features as issues, it adds one comment to the feature issue, only after that pull request is open. It never edits the issue's text or state.

An entry naming no feature drains as before. A feature matching nothing, or more than one, is reported as not recorded. So is any failed lookup, read or write. None of these stops the drain.

## Key Invariants

1. The recorded reference is the repeat key, compared whole. A change already shown is never recorded again.
2. No feature page or feature issue is ever created.
3. A declined or stopped run changes no feature issue.
4. Only a listed feature issue of the repository configured for epics receives a comment.
5. Only a comment from an owner, member or collaborator proves a change is already shown. When the comments cannot all be read, nothing is posted.
6. A title cannot notify a person, add a link or hide content.
7. With features as issues, a drain creates and changes no feature page.

## Integration Points

- [distiller](distiller.md) — calls the recorder once for each drained fix or intake entry and decides only when to call it.
- [distillation-pr-riders](distillation-pr-riders.md) — carries the page line in the pull request; the issue comment waits until that request is open.
- [intake-approval-gate](intake-approval-gate.md) — settles the feature an intake entry names, which is what gets recorded.
- [fix-lane](fix-lane.md) — its entries may name a feature and the reference recorded here.
- [feature-listing](feature-listing.md) — its feature marker decides which issue may receive a comment.

## Decision Log

### 2026-12-14 — #1192 — Record a landed change where the repository already shows its features

A fix or intake entry is deleted after its drain, so the feature it named was lost. The change is now written where a lead already reads that feature. A command does the lookup, the repeat check and the write, because "never twice" and "only on a real feature" are exact rules a test can hold. Each issue-mode change is a comment because the issue's text holds the record the feature listing reads. The link is the reference the entry recorded, never a substituted pull request. The comment is posted after the pull request opens, so a declined run has nothing to undo, and a change stays on its issue even if that pull request is closed unmerged. A title first had characters stripped, which could still rebuild a live link, so it is now shown as code text. Refuted alternatives: write nothing and list changes on request, which loses because nothing remains to list from; let the stage write by hand, which cannot reliably find its own earlier record; keep a changes list in the issue's text, which risks the listing on every drain; link the pull request that closed a named issue, which swaps the reference; post after merge, which no stage can do.
