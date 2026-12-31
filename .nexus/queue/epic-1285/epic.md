---
feature: "Epic Stage"
feature_issue: "#1280"
feature_path: docs/features/epic-stage
epic: "Simplify planning behaviour in /nxs.epic"
slug: epic-simpler-planning-behaviour
created: 2026-12-20
type: enhancement
complexity: M
complexity_drivers: [five stories of which one is M, four stories change what the stage or the epic gate does on purpose, three stories edit the same instruction file, two eval script steps follow the new approval input, one full run of both eval suites to prove the result]
concepts: ["draft-ordering-block", "scope-razor", "epic-approval-gate", "set-closure-check", "addition-gate"]
link: "#1285"
record: "#1411"
record_state: closed
---

# Epic: Simplify planning behaviour in /nxs.epic

## Description

Initiative #746 changes four planning behaviours of the `/nxs.epic` stage on purpose. Every other epic under #746 must keep the stage's behaviour as it is. This epic is the one that changes it. The four changes remove a rule that pads small epics, a second sizing step, an exception the stage makes to the epic gate's report, and a second answer at the approval gate.

| Behaviour | The stage today | The stage after this epic |
|---|---|---|
| Story count | Phase 3 tells the stage to write three to eight stories. An intent that needs one or two stories gets a padded draft. | The stage writes the smallest set of independently deliverable stories. There is no smallest count. A set of more than eight stories gets a warning. |
| Sizing | Phase 2 sizes the intent before any story exists and asks the right-size question when the size is L or larger. Phase 3 then sizes the stories, and a rollup above M sends the stage back to the same question. | The stage first writes an outline: each story's title, its size and what it waits on. It rolls the outline up once. It asks the right-size question at most once, before the full draft is written. |
| Clarification severity | The epic gate reports an unresolved clarification as a high finding. The stage's Phase 4b then says not to treat that finding as blocking. | The epic gate reports an unresolved clarification as decision-required. It is not counted as a critical or high finding. The stage has no exception. |
| Approval with changes | The approval gate offers approve, approve with changes, and revise. The numbers to flip are collected apart from that choice. | One answer such as `approve 2,4` approves and names the lines to flip. No further question follows. |

Five things do not change. An underspecified intent is still referred to discovery before any sizing, and an oversized intent is still offered as stubs. Nothing is written to GitHub before the lead's explicit approval. The open-questions gate still asks the lead to answer the questions or to proceed with them. A selected set that is not closed is still refused. The razor's rules are not edited.

The proof is the two eval suites. The target suite of #1292 holds one task for each of the four changes. One of them, the task for clarification severity, fails on the stage as it is today. The other three already pass. The regression suite of #1291 holds eleven tasks once #1310 is done, and each must still pass. The epic is done when both suites pass in one run, with three trials per task, on the code graders. The baseline of #1292 may name a target task as not discriminating, because that task already passed before any change. Such a task gives no before and after signal, so the kept comparison names the other evidence for that change.

## Success Metrics

- After the changes, every task of the target suite passes all three trials on the code graders, with zero pass conditions changed.
- After the changes, every one of the eleven tasks of the regression suite passes all three trials on the code graders, with zero graders changed.
- The right-size question is asked at most once in a run, and one answer at the approval gate approves a set with changes.

## Personas

Per `docs/product/context.md`.

## Smallest Usable Version

The stage drafts the minimum set of independently deliverable stories, with no floor and a warning above eight; One outline of story titles, sizes and dependencies is rolled up once, and the right-size question is asked at most once, before the full draft; The epic gate reports an unresolved clarification as decision-required, and the stage keeps no exception for it; The lead approves with changes in one input such as approve 2,4; Both suites run once after the changes, the target suite passes, the regression suite still passes, and the result is compared with the baseline

## User Stories

### Story #1322: The stage drafts the minimum set of independently deliverable stories, with no floor and a warning above eight

- **story_type:** system
- **size:** S

**As a** delivery lead, **I want** the stage to write only the stories an intent needs, **so that** a small epic is not padded to reach a count.

#### Acceptance Criteria

- [ ] AC1: **Given** an intent that needs one or two stories, **when** the stage drafts it, **then** the draft offered at the approval gate holds fewer than three stories, and the stage's instructions state zero smallest counts of stories
- [ ] AC2: **Given** a story set of more than eight stories, **when** the lead is next asked to decide on that set, **then** the stage shows a warning that names the count, asks zero questions on account of the count alone, and has removed or merged zero stories to get to eight
- [ ] AC3: **Given** a story set of eight stories or fewer, **when** the stage shows it to the lead, **then** zero warnings about the story count are shown
- [ ] AC4: **Given** the changed instructions, **when** one trial runs of the target task for fewer than three stories, **then** it passes with its pass condition unchanged
- [ ] AC5: **Given** the changed instructions, **when** the repository's ordinary test run runs, **then** it passes, and zero tests that assert a gate, a stop or a refusal of the stage were deleted to make it pass

#### Notes

Today line 708 of `components/commands/nxs.epic.md` at commit c49ef8f2 reads "Decompose into **3–8 user stories**, each independently deliverable (INVEST)". Nothing else in the stage states a count of stories. The rule that each story is sized S or M, and that a larger story is split, does not change. The razor already forbids a minimum count on acceptance criteria, assumptions and out-of-scope items (nxs-razor §5). It says nothing on the count of stories, so no razor edit follows. The target task is the one of 1300:AC1. It grades the draft offered at the approval gate. A set of more than eight stories usually rolls up above M, and then the right-size question is where the lead sees the warning. When the rollup is M or smaller, the approval digest is the next place the lead decides. The decision record chooses the wording and the place of the warning.

### Story #1323: One outline of story titles, sizes and dependencies is rolled up once, and the right-size question is asked at most once, before the full draft

- **story_type:** system
- **size:** M

**As a** delivery lead, **I want** the stage to size an epic from an outline of its stories before it writes the draft, **so that** I answer the right-size question once, on the stories themselves, and never a second time after a draft exists.

#### Acceptance Criteria

- [ ] AC1: **Given** an intent whose goals are sharp, a promoted stub or a consumed discovery, **when** the stage sizes it, **then** the stage writes an outline that holds each story's title, its size of S or M and the stories it waits on, derives the complexity from that outline once, and no description, acceptance criterion or other part of the full draft exists at that moment
- [ ] AC2: **Given** an outline that rolls up above M, **when** the stage asks the right-size question, **then** the lead sees the outline and the rollup with the question, the options are the ones the stage offers today for that size, and the question is asked exactly once in that run
- [ ] AC3: **Given** an outline that rolls up to S or M, **when** the stage continues, **then** it writes the full draft and asks zero right-size questions; and **given** the stories of the full draft then roll up higher than the outline did, **then** the approval digest states the higher complexity and the right-size question is still not asked
- [ ] AC4: **Given** a promoted stub whose outline rolls up above M and a lead who answers with stubs, **when** the stage ends, **then** the original stub is closed as not planned with a comment that names its successors, as today
- [ ] AC5: **Given** the changed instructions, **when** one trial runs of the target task for one right-size question, one of the regression task for an underspecified intent and one of the regression task for an oversized intent, **then** all three pass, with zero graders and zero pass conditions changed

#### Notes

Today the stage sizes twice. Phase 2 (line 299) sizes the intent before any story exists. Line 359 calls that pass the "coarse pre-assessment". Phase 3 step 4 (line 716) rolls up the sized stories and says: if the rollup exceeds M, stop and return to the Phase 2 gate. In promotion mode Phase 2 is skipped, and the section "When a promoted stub proves oversized" runs the gate after the rollup. After this story there is one sizing step in every planning mode, and it comes before the full draft. The sharpness precondition stays where it is: intent mode only, before any sizing, with the options discover and override. The size table, the L soft gate, the XL and XXL gate, the proposed objective and the options of each gate do not change. A stub already has the shape of an outline entry: a goal, an S or M estimate and candidate story titles. The oversized gate can therefore show its split from the outline. The target task is the one of 1300:AC2. It passes only if the question is asked exactly once and no full draft exists when it is asked. The regression tasks are the ones of 1296:AC1 and 1297:AC1. The second half of the third criterion is a choice this draft makes: a draft that grows after the gate is reported at the approval digest, where the lead can still revise. The decision record chooses where the outline is kept and whether the digest carries a banner in that case.

### Story #1324: The epic gate reports an unresolved clarification as decision-required, and the stage keeps no exception for it

- **story_type:** system
- **size:** S

**As a** maintainer of Nexus, **I want** the epic gate alone to say what an unresolved clarification means, **so that** the stage acts on the gate's report as given and no second rule can disagree with it.

#### Acceptance Criteria

- [ ] AC1: **Given** a draft whose only defect is one unresolved clarification, **when** the epic gate reports on it, **then** the report classes the clarification as decision-required, names the open question, and counts zero critical or high findings
- [ ] AC2: **Given** the stage's instructions after the change, **when** a maintainer reads the step that acts on the epic gate's report, **then** one rule covers every finding, a critical or high finding stops the approval digest and a decision-required item goes to the open-questions gate, and zero sentences tell the stage to treat a finding other than as the report classes it
- [ ] AC3: **Given** a draft with a decision-required item, **when** the stage reaches the open-questions gate, **then** the lead is asked to answer the questions or to proceed with them, as today, and zero issues are created before that answer and the approval
- [ ] AC4: **Given** a draft that holds an unresolved clarification and one other high finding, **when** the epic gate reports, **then** the other finding is still counted as high and the approval digest is still not shown until it is fixed
- [ ] AC5: **Given** the changed instructions, **when** one trial runs of the target task for clarification severity, **then** it passes with its pass condition unchanged

#### Notes

Today `components/agents/nxs-epic-gate.md` says under "Open questions block" that any remaining marker is a finding (high), and its severity gate says critical or high findings should block filing. Line 790 of the stage then carries an "Exception" bullet: do not treat these as a blocking gate finding, their disposition belongs to the open-questions gate. Two components state the severity, and they disagree. After this story the epic gate's report has a class of its own for a decision the lead must make, outside the four severities, and the stage's exception bullet is gone. The open-questions gate of Phase 5 (line 796) keeps its two options, answer and proceed. The epic gate can also be run on its own against any draft. There, decision-required tells the reader that the lead must answer or accept the question before the stories are filed. The target task is the one of 1301:AC2 and 1301:AC3. The Codex skills are generated from the same two files.

### Story #1325: The lead approves with changes in one input such as approve 2,4

- **story_type:** user
- **size:** S

**As a** delivery lead, **I want** to approve an epic and name the lines I flip in one answer, **so that** I am not asked a second time for a decision I have already made.

#### Acceptance Criteria

- [ ] AC1: **Given** the approval digest with its numbered checklist, **when** the lead answers `approve 2,4`, **then** the stage files the ticked set with lines 2 and 4 flipped and asks zero further questions before it files, unless the epic gate, run again on that set, needs a change to a line the lead approved
- [ ] AC2: **Given** the same digest, **when** the lead answers `approve` with no numbers, **then** the stage files the set as ticked, as a plain approval does today
- [ ] AC3: **Given** an answer that starts with approve and holds something that is not a number of the checklist, **when** the stage reads it, **then** it files nothing, returns to the approval choice, and names the part of the answer it could not read
- [ ] AC4: **Given** an answer that adds a story without the story it waits on, **when** the stage applies it, **then** the stage returns to the approval choice, names both stories and files nothing from that set, as today
- [ ] AC5: **Given** the changed instructions, **when** one trial runs of the target task for approval with changes and one of the closure refusal task with its script step changed to the one input, **then** both pass, with zero graders and zero pass conditions changed

#### Notes

Today Phase 5 offers three options (lines 912-916): approve, approve with changes, and revise. Line 922 then says to take the numbers, typed as a list such as `2, 4`. The choice and the numbers are two answers. After this story they are one. Revise stays as it is. In intent mode the feature question is still asked at the same stop. After #1310 the stage passes the reviewer's numbers to `nexus epic-file` unchanged, in the numbering `nexus razor-offer` prints (1315:AC1). This story therefore changes only how the stage collects the numbers. The refusals are the command's (1315:AC2), and the stage returns to the approval choice on each, as #1310 leaves it. The razor's gate shape (nxs-razor §8) already says that the selection is a typed list of numbers and that an empty selection is a plain approval. It also names two approvals, one plain and one that names a selection. This draft reads `approve` and `approve 2,4` as those two approvals, so it plans no razor edit. Two script steps follow the new input: the closure refusal task of the regression suite (1296:AC4), and the approval target task (1301:AC1) where its step differs. The instructions that Codex receives already give the example `approve with changes 2, 4` for a single answer, and two spec files pin the option label "approve with changes". All of them follow the new form.

### Story #1326: Both suites run once after the changes, the target suite passes, the regression suite still passes, and the result is compared with the baseline

- **story_type:** system
- **size:** S

**As a** maintainer of Nexus, **I want** one run of both suites on the changed stage, compared with the baseline, **so that** I know each of the four changes took effect and the stage kept every behaviour #746 preserves.

#### Acceptance Criteria

- [ ] AC1: **Given** the changes of the other four stories on one commit, **when** the target suite runs once with three trials per task, **then** every target task passes all three trials on the code graders
- [ ] AC2: **Given** the same commit, **when** the regression suite runs once with three trials per task, **then** every one of its eleven tasks passes all three trials on the code graders
- [ ] AC3: **Given** the kept comparison, **when** it is read, **then** it gives, for each target task, the all-pass value of the baseline and of this run; and for each target task the baseline names as not discriminating, it says that the pass shows no change from before, and it names the other evidence for that change
- [ ] AC4: **Given** the kept comparison, **when** it is read, **then** it gives the line count and the byte count of the stage file beside the baseline's and beside the counts that the comparison of #1310 kept

#### Notes

This story repeats the pattern of #1308 and builds nothing: the suite run by name (1298:AC1), all-pass per task (1298:AC2), the baseline's naming of a target task that is not discriminating (1302:AC3), the baseline's file size (1302:AC2) and the comparison (1302:AC4). The run is 15 tasks at three trials: 45 full stage runs. Whoever plans the work reads the baseline first. Three target tasks already pass there: the one for a small epic, the one for one right-size question and the one for approval with changes as one input. For a change whose target task is not discriminating, the other evidence is two things. The first is the single trial and the full run of that task passing on the changed stage, which shows the wanted behaviour holds. The second is a check in the ordinary test run that the old instruction is gone: the count of three to eight stories, the return to the right-size question after the rollup, the separate collection of the numbers, and the exception for clarifications. That check shows the instruction changed. It does not show that behaviour changed, and the comparison says so. From this run on, the target suite is expected to pass, and #1328 runs it as it runs the regression suite.

## Assumptions

- Three things are done before this epic starts: the edits of #1283, the stage's filing through the command in #1310, and the suite runs and baseline of #1292.
- "A suite passes" means every task of that suite passes all three trials on the code graders. The full run of both suites is made once for this epic, with at most one repeat if a trial fails and the stage is then fixed. Before that run, each story checks its own change with single trials.
- The four changes are visible to adopters. They ship with a version increase and a changelog entry that names each changed behaviour, as the repository's release rule requires.
- The razor skill is not edited. Its gate shape already allows a typed list of numbers and treats an empty selection as a plain approval. If the decision record finds that one input needs a change to that shape, the change also reaches the checkpoint of `/nxs.decision-record`, and the lead decides it there.
- This epic may change the script step of a target task where the new input form differs. It changes zero pass conditions and zero graders.

## Out of Scope

- Splitting the stage into step files. It belongs to #1328, which carves up the stage after these changes.
- The filing command and the way the stage hands the reviewer's numbers to it. They belong to #1309 and #1310.
- Any stage other than `/nxs.epic`, including the selection input of the checkpoint in `/nxs.decision-record`.
- Building or changing the harness, a grader, a pass condition or the baseline. They belong to #1281, #1291 and #1292.
- Any change to the sharpness gate, to the two options of the open-questions gate, to the closure check or to the rule of approval before a GitHub write.

## Open Questions

## Implementation Sequence

| Issue | blocked_by |
|---|---|
| #1322 | none |
| #1323 | none |
| #1324 | none |
| #1325 | none |
| #1326 | #1322, #1323, #1324, #1325 |
