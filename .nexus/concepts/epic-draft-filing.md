---
title: "Epic Draft Filing"
aliases: ["filing command", "epic-file", "file an approved draft", "stop before filing", "filing result", "filing read-back", "story creation groups"]
touches: ["epic-issue-filing", "resumable-batch-filing", "derived-filing-body", "draft-ordering-block", "backlog-stub", "issue-asset-store", "approved-set-filing", "planning-run-folder", "publishing-config-resolution", "feature-listing", "filing-repeat", "applied-selection", "clean-body-assertion", "finish-offer", "epic-feature-rule"]
last_updated_by: "#1430"
status: active
verification: verified
---

# Epic Draft Filing

One plain command files an approved epic draft, from the feature issue to the deferral stub, and uses no model. It composes the existing filers and checkers. The epic stage files every approved draft through it.

## How It Works

The caller names the draft in its run folder and the numbers the reviewer typed. What takes judgment stands in one file in that folder: the feature's one-line statement, each story's labels, the stub's line and estimate, and the decisions comment.

Whatever reading can check is checked before the first write to the tracker. The caller can ask for a stop at that point. It then applies the selection, says what is missing and what remains, and files nothing.

Stories go to the batch filer in groups. A new group starts when the next story waits on one in the current group. A last pass over all stories links them to the epic, records their blockers and resolves references. The decisions comment and the docs-tree navigation come between the stories and the stub.

The command then reads the tracker back and sets missing links and kind markers. It returns one result, which names every filed issue, each step that remains and every refusal.

## Key Invariants

1. A missing value, a faulty body, an unknown story label or a complexity that does not fit a changed story set stops the run before any write to the tracker.
2. Issues are created only in this order: the feature issue when one is owed, the epic, the stories, the deferral stub when one is owed. No epic is created or promoted while its feature issue lacks the marker.
3. Stories follow the ordering block. After a failed create, no later group and no stub is started.
4. A filing is complete only when the tracker confirms every parent link, feature link and kind marker. An issue type the repository lacks stops the run before any write for a feature issue, and only warns for the others.
5. The run folder is removed only after a complete result was returned.
6. A checkout that files epics and stories in different repositories, or whose repositories cannot be told, is refused before anything is changed.
7. A stub is filed only for asked-for stories left out, and never when the promoted stub's own deferral counted one story.

## Integration Points

- [epic-issue-filing](epic-issue-filing.md) — creates the epic or promotes the stub through this single-issue path, and is never called for an epic already recorded.
- [resumable-batch-filing](resumable-batch-filing.md) — files the feature issue, the stories and the stub as separate batches, each keeping its ledger until the run folder is removed.
- [derived-filing-body](derived-filing-body.md) — prepares and checks the epic body and every story body before the first write.
- [draft-ordering-block](draft-ordering-block.md) — the order in which stories are grouped and created, and the source of their blockers.
- [backlog-stub](backlog-stub.md) — files the reviewer's declined asked-for stories as one deferral stub, after every story exists.
- [issue-asset-store](issue-asset-store.md) — publishes each asset a body names before the first create, and creates no issue when a publish fails.
- [approved-set-filing](approved-set-filing.md) — how the epic stage uses this command: one call that stops before filing, then one that files.
- [planning-run-folder](planning-run-folder.md) — accepts only a draft directly inside such a folder, and removes the folder after a complete filing.
- [publishing-config-resolution](publishing-config-resolution.md) — resolves the epic and story repositories here and refuses to file when they differ.
- [feature-listing](feature-listing.md) — reuses the feature issue the draft names, or files and closes a new one before the epic.
- [filing-repeat](filing-repeat.md) — how the same command finishes a filing that stopped partway.
- [applied-selection](applied-selection.md) — turns the reviewer's typed numbers into the filed set before any body is prepared.
- [clean-body-assertion](clean-body-assertion.md) — the check for surviving drafting marks, run over the epic body and every story body.
- [finish-offer](finish-offer.md) — asks this command what remains of a partly filed run, and calls it to file the rest.
- [epic-feature-rule](epic-feature-rule.md) — where features are issues, a draft with no feature is a missing value, refused before assets and feature issues are written.

## Decision Log

### 2026-12-28 — #1309 — One tested command files the approved draft, in the stage's order

Filing by hand meant that a model copied text and numbers between files, and no test could show a dropped step. The command does the same work as code. It keeps the stage's order of creates, so the stage can switch to it later without a change to what the eval tasks grade.

Judgment stays with the caller, in one file in the run folder, because a repeat may have only that folder. Refuted alternative: one option for each value, which a repeat in a new process would not have.

Every body is prepared and checked before the first write, because a fault found after the epic exists leaves a half-filed epic. Prose that names a sibling as "the third story" is filed as written. Refuted alternative: turn such phrases into issue numbers. The same words can mean a story of another epic, and the wrong link would go unnoticed.

Complete means confirmed on the tracker, because the filers only warn when a link or a marker fails. Refuted alternative: make the filers fail instead, which would change every other batch.

Stories are filed in groups because the batch filer continues after a failed create, so a story could exist before one it waits on. Refuted alternative: teach the shared filer to skip such a story, which changes every other batch.

The caller asks for the stop before filing. Refuted alternative: always stop when the selection changed the story set. A plain approval often leaves stories out, so one call would often not file.

Two repositories are refused, because the batch filer looks up the epic's number in the story repository and could link a story to an unrelated issue. Refuted alternative: link the stories inside this command, which repeats the filer's work. The repair belongs to #1394.

### 2026-12-28 — #1400 — The decisions comment is posted with the call the graders read

The command posted the decisions comment through a different call from the one the epic stage uses. The eval graders look only at the stage's call, so a discovery filed by the command could not pass. That blocked the stories of #1310. The command now makes the same call as the stage and sends the text as a file, so a long set of decisions no longer has to fit on a command line. The comment, its marker and its place are unchanged.

### 2026-12-29 — #1310 — The epic stage files through this command

The stage used to file by hand while this command stood ready. It now calls the command twice after each approval: once with the stop before filing, and once to file. The command's own behaviour did not change. Why the stage makes two calls is recorded on [approved-set-filing](approved-set-filing.md).

### 2026-12-29 — #1409 — Assets are published before the first issue

The command used to attach assets after the issues existed. It now publishes every named asset first, so each issue is created with its final references and is not edited for them. All asset checks run before the publish, with the same replacement the filing uses. A draft that would keep a local path is therefore refused while the store is still untouched. Refuted alternative: publish first and check afterwards, which would leave files in a store that is never cleaned.

### 2026-12-31 — #1430 — Reciprocal link from epic-feature-rule

Mechanical reciprocity fan-out. Where features are issues, a draft with no feature is a missing value, refused before assets and feature issues are written. Nothing this page already states has changed.
