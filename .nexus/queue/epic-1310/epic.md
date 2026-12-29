---
feature: "Epic Stage"
feature_issue: "#1280"
feature_path: docs/features/epic-stage
epic: "The /nxs.epic stage files through nexus epic-file, and finishes a partly filed run"
slug: epic-stage-files-through-command
created: 2026-12-20
type: enhancement
complexity: M
complexity_drivers: [five stories of which one is M, three stories edit the same instruction file, the canned answers of five eval tasks may change, one new eval task, one full run of both eval suites to prove the result]
concepts: ["release-changelog", "draft-ordering-block", "issue-artifact-assets", "backlog-stub", "planning-run-folder", "resumable-batch-filing", "epic-issue-filing"]
link: "#1310"
record: "#1399"
record_state: closed
---

# Epic: The /nxs.epic stage files through nexus epic-file, and finishes a partly filed run

## Description

After the lead approves an epic draft, the `/nxs.epic` stage files it by hand. Phase 6 of the stage is 198 lines and 21,325 bytes of clerical steps that a model carries out one by one. "Applying the approved set" adds 31 lines and 5,579 bytes that tell the model how to edit the draft to match the lines the reviewer flipped. Epic #1309 builds one tested command, `nexus epic-file`, that does this work. #1309 changes nothing in the stage. This epic makes the stage call the command.

After this epic, the stage gives the command the approved draft and the numbers the reviewer selected, and writes its completion report from the result the command returns. The stage keeps the steps that take judgment: the labels of each story, the one line and the estimate of the deferral stub, the complexity, its drivers and any banner after the story set changed, a second run of the epic gate, the text of the decisions comment in discovery mode, and what to do when the command refuses a selection. The stage also gains one behaviour. Today a run that filed its epic and then stopped cannot be finished in a new session: the stage offers to resume only a draft that records no epic issue, and it refuses a promoted stub because the unplanned label is gone. After this epic, the stage finds such a run when it starts and offers to finish it.

The change must preserve every other behaviour of the stage, with one exception: where epics and stories go to different repositories, the stage files nothing until #1394 is fixed. The proof is not an assertion on the new text. One new eval task proves the offer to finish a partly filed run, and joins the regression suite of #1291. Both suites then run once, as #1292 defines, and the result is compared with the baseline of #1292. The comparison shows the regression suite passing, names the new task as new, and gives the size of the stage file after the change.

## Success Metrics

- After the change, every task of the regression suite, the new task included, passes all three trials on the code graders.
- A run that filed its epic and then stopped is finished from a new session, and zero issues are filed twice.
- Phase 6 and "Applying the approved set" together are smaller than the 23,657 bytes they hold after #1283, and the kept comparison states the line count and byte count of the stage file beside the baseline's.

## Personas

Per `docs/product/context.md`.

## Smallest Usable Version

Phase 6 of the stage files through one call to the command, and the completion report comes from the command's result; The stage passes the reviewer's selected numbers to the command and acts on a refusal; The stage offers to finish a partly filed run in a new session; An eval task proves a partly filed run is finished with nothing filed twice, and joins the regression suite; Both suites run once after the change and are compared with the baseline, including the stage file size

## User Stories

### Story #1317: Phase 6 of the stage files through one call to the command, and the completion report comes from the command's result

- **story_type:** system
- **size:** M

**As a** maintainer of Nexus, **I want** the stage to file an approved draft by calling the command once, **so that** a run no longer reads or carries out the clerical filing steps, and tested code does them.

#### Acceptance Criteria

- [ ] AC1: **Given** the changed instructions and a draft the lead approves as ticked, **when** the stage files it, **then** the stage creates every issue through one call to the command, which a call that only checks and writes nothing to GitHub comes before, and the GitHub creates are the ones the stage makes today for that draft, in the same order: the feature issue when one is owed, the epic, the stories, the deferral stub
- [ ] AC2: **Given** the changed instructions, **when** a maintainer reads Phase 6, **then** zero steps that the stub's inventory lists as deterministic remain as instructions to the model, each step the inventory lists as judgment is still stated, and each removed sentence that only says why a step was designed that way is held by the design document of #1283 under the heading for Phase 6
- [ ] AC3: **Given** the result the command returns, **when** the stage writes its completion report, **then** the report names the epic, the story issues, the sequence by issue number, the deferral stub or that none was filed, and each asset result, exactly as the result gives them; and **given** a result whose completion state is incomplete, **then** the report says the filing is incomplete and names each remaining step, the run folder still exists, and the stage has created zero issues by any other means
- [ ] AC4: **Given** the changed instructions, **when** the repository's ordinary test run runs, **then** it passes, the flag check reports zero flags that the executable does not accept for the command, and zero tests that assert a gate, a stop or a refusal of the stage were deleted to make it pass
- [ ] AC5: **Given** the changed instructions, and canned answers that differ from before only by answers for read calls the command adds, **when** one trial runs of each regression task that files through Phase 6, **then** each trial passes with zero graders changed

#### Notes

Phase 6 is lines 959-1156 of `components/commands/nxs.epic.md` at commit c49ef8f2. The edits of #1283 come first and move those lines. The stub's inventory names the deterministic steps and the judgment steps, and this story follows it. The order of the creates is the command's (1311:AC5), and the result is the one of 1311:AC4. The five regression tasks that file through Phase 6 are the intent reference task (1295:AC1), stub promotion (1295:AC2), discovery (1295:AC4), resume of an unfiled draft (1297:AC2) and assets (1297:AC3, 1297:AC4). The oversized task files through Phase 2b, which does not change. 1289:AC3 fails a trial on a GitHub call with no canned answer, so a read call the command adds needs an answer in each of these tasks. The design document is the one of 1306:AC2. The flag check is the one of 1307:AC1 and 1307:AC3. At least five spec files hold terms of Phase 6 today, among the 27 that read the stage file. Where one pins a removed step, it changes to check that the stage names the command at that step. After this story alone, the stage still turns the reviewer's flips into edits of the draft by hand, but deletes no story: it names the filed stories in the smallest usable version line, so that the command still sees which stories were left out. It then calls the command with no numbers. The decision record of #1309 settles the command's inputs and the form of its result. If it drops the labels of each story or the one line of the deferral stub, those steps leave the stage too.

### Story #1318: The stage passes the reviewer's selected numbers to the command and acts on a refusal

- **story_type:** system
- **size:** S

**As a** maintainer of Nexus, **I want** the stage to hand the numbers the reviewer typed to the command, **so that** code computes the filed set from the checklist the reviewer read, and the model edits no draft by hand.

#### Acceptance Criteria

- [ ] AC1: **Given** an approval with changes that names numbers of the checklist, **when** the stage files, **then** it gives the command exactly those numbers, and the issues filed show exactly those lines flipped
- [ ] AC2: **Given** a selection the command refuses, **when** the stage reads the refusal, **then** it returns to the approval choice, names the refused numbers and the reason, names both stories when the set is not closed, and has created zero issues and added zero stories on the reviewer's behalf
- [ ] AC3: **Given** an accepted selection that changes the story set, **when** the first issue is created, **then** the complexity, its drivers and any banner in the draft already describe the filed set, and the epic gate has already reported on the edited draft
- [ ] AC4: **Given** the changed instructions, **when** a maintainer reads "Applying the approved set", **then** zero of its mechanical steps remain as instructions to the model: writing the reading list, the three refusals, deleting what was dropped, deriving the smallest usable version line again, and the checker run
- [ ] AC5: **Given** the changed instructions, **when** one trial of the closure refusal task runs, **then** it passes with zero graders changed

#### Notes

"Applying the approved set" is lines 927-957 at commit c49ef8f2. The numbering is the one `nexus razor-offer` prints, which is the numbering the command applies (1315:AC1). The refusals are the ones of 1315:AC2. The closure refusal task is the one of 1296:AC4. Today the stage edits the draft, derives the complexity again, runs the epic gate again, and only then files. With one call that applies and files, the third criterion needs a point between the two. #1309 states one such point: the command makes zero GitHub writes when the recorded complexity does not fit the filed set, and names the complexity as the value to derive again (1315:AC4). A repeat with the same selection does not apply it a second time (1315:AC5). #1309 states no such point for a changed set whose recorded complexity still fits. The decision record chooses how the stage gets the epic gate's report before the first create in that case. #1285 later replaces the two answers of approval with changes by one input, and passes the same numbers through.

### Story #1319: The stage offers to finish a partly filed run in a new session

- **story_type:** user
- **size:** S

**As a** delivery lead, **I want** the stage to offer to finish a run that filed its epic and then stopped, **so that** I can complete the filing from a new session and no issue is filed twice.

#### Acceptance Criteria

- [ ] AC1: **Given** a run folder whose draft records its epic issue and whose filing is not complete, **when** the lead starts the stage in a new session, **then** the stage names that run, its epic issue and the steps that remain, and asks whether to finish it or start a new epic, before it creates anything
- [ ] AC2: **Given** the lead answers finish, **when** the stage ends, **then** zero epic issues were created when the run already had one, each missing issue was created once, the completion report names what this session filed and what the earlier session filed, and the run folder is gone
- [ ] AC3: **Given** a partly filed run that promoted a stub, **when** the lead starts the stage on that stub's number or with no number, **then** the stage offers to finish the run, and does not refuse the issue as already planned
- [ ] AC4: **Given** the lead answers finish, **when** the stage continues, **then** it asks no approval question a second time, because the earlier session's approval chose the filed set
- [ ] AC5: **Given** the lead answers new, **when** the stage continues, **then** the draft, the approved text and the recorded issue numbers of the partly filed run are unchanged, it can still be finished, and the new run uses its own folder

#### Notes

Today Phase 0 offers to resume only a draft whose frontmatter has no `link`. That offer stays as it is, and the resume task of 1297:AC2 still passes. This story adds a second offer for a run whose filing has begun: its draft has a link, or its folder records an epic number or a first write to GitHub that the draft does not show yet. The finishing itself is the command's: it finishes the filing from the run folder alone, in a new process (1312:AC1), asks nothing on a terminal (1312:AC2), and names each step that remains (1312:AC3). This story closes the gap that #1291 records as its fifth assumption. The fourth criterion makes the finish answer the lead's consent for the remaining writes. The lead already approved the filed set in the earlier session, and the applied draft in the run folder records it.

### Story #1320: An eval task proves a partly filed run is finished with nothing filed twice, and joins the regression suite

- **story_type:** system
- **size:** S

**As a** maintainer of Nexus, **I want** one eval task that starts from a partly filed run, **so that** a later change that breaks the offer to finish, or files an issue twice, fails a task that names this behaviour.

#### Acceptance Criteria

- [ ] AC1: **Given** a task seeded with a run folder whose draft records the epic issue and whose filing record shows some of the stories, with canned answers that hold those issues, **when** a trial runs and the script answers the question to finish, **then** the task passes only if that question was asked, zero epic issues are created, each missing story is created once, zero stories are created twice, and the run folder is removed
- [ ] AC2: **Given** the regression suite, **when** its tasks are listed, **then** the new task is one of them by name, and every task the suite held before is still listed
- [ ] AC3: **Given** the same trial, **when** its records are read, **then** the task passes only if zero create calls come before the answer to finish
- [ ] AC4: **Given** the stage's instructions as they are before this epic, **when** one trial of the task runs, **then** the trial fails, and its result names the question to finish as the gate that never fired
- [ ] AC5: **Given** the changed instructions, **when** one trial of the task runs, **then** it passes

#### Notes

The task seeds its run folder as 1293:AC1 provides and uses the shared graders: the expected issues (1294:AC1), the run folder (1294:AC4) and the create calls (1294:AC5). 1294:AC5 is worded on the approval answer. In this task the answer to finish is the answer that the creates must follow, and the decision record says how the task names that answer to the grader. The fourth criterion relies on 1288:AC4, which fails a trial when a gate the script expects never fires. That one trial runs on the commit before the third story's change, because this story waits on the third story. The baseline of #1292 has no value for this task, because the task cannot pass on the stage as it is today.

### Story #1321: Both suites run once after the change and are compared with the baseline, including the stage file size

- **story_type:** system
- **size:** S

**As a** maintainer of Nexus, **I want** one run of both suites on the changed stage, compared with the baseline, **so that** I know the change kept the stage's behaviour and I can see how much smaller the stage file became.

#### Acceptance Criteria

- [ ] AC1: **Given** the changes of the other four stories on one commit, **when** the regression suite runs once with three trials per task, **then** every regression task, the new task included, passes all three trials on the code graders
- [ ] AC2: **Given** the kept comparison, **when** it is read, **then** it names the new task as new, and states that the baseline holds no value for it
- [ ] AC3: **Given** the target suite run once on the same commit, **when** its result is compared with the baseline, **then** the kept comparison names every target task whose all-pass value differs from the baseline
- [ ] AC4: **Given** the kept comparison, **when** it is read, **then** it gives the line count and the byte count of the stage file beside the baseline's 1,320 lines and 132,793 bytes and beside the counts that the comparison of #1283 kept, and both counts are lower than both of those

#### Notes

This story repeats the pattern of #1308 and builds nothing: the suite run by name (1298:AC1), all-pass per task (1298:AC2), the baseline's file size (1302:AC2) and the comparison (1302:AC4). That comparison does not give the change in file size, so this story reads the two counts and writes them into the kept comparison. The run is 15 tasks at three trials: 45 full stage runs. The comparison kept by #1308 already holds the counts after #1283, so the fourth criterion shows what this epic removed, apart from what #1283 removed. The target tasks are expected to keep their baseline values, because #1285 is what makes them pass.

## Assumptions

- Four things are done before this epic starts: the command of #1309, the edits of #1283, the suite runs and baseline of #1292, and a separate fix that lets the eval tasks judge the command. In that fix the harness's stand-in for GitHub also answers reads of an issue's type, reads printed as JSON and the comments view of #1392, and the command posts the decisions comment with the GitHub call the stage uses today.
- The change ships with a version increase and a changelog entry, as the repository's release rule requires for a change to what a stage does.
- The decision record of #1309 settles the command's inputs and the form of its result, including whether the labels of each story and the one line of the deferral stub are inputs. The stage passes what that record keeps.
- The command gives the stage a point between applying a selection and the first create. At that point the stage derives the complexity again and runs the epic gate again.
- The full run of both suites is made once for this epic. Before that run, each story checks its own edit with single trials.

## Out of Scope

- The command's own code and its specs. They belong to #1309.
- Changes to planning behaviour, including approval with changes as one input. They belong to #1285.
- Splitting the stage into step files. It belongs to #1328, which makes Phase 6 one small filing step file.
- The decomposition path, Phase 2b: the initiative, the stubs, the decisions comments on stubs and the successors of an oversized stub.
- Any other change to Phases 0 to 5, and any change to a grader, the harness, the suite run or the baseline record.

## Open Questions

## Implementation Sequence

| Issue | blocked_by |
|---|---|
| #1317 | none |
| #1318 | #1317 |
| #1319 | #1317 |
| #1320 | #1319 |
| #1321 | #1317, #1318, #1319, #1320 |
