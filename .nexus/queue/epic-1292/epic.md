---
feature: "Epic Stage"
feature_issue: "#1280"
feature_path: docs/features/epic-stage
epic: "A target eval suite for /nxs.epic, three-trial suite runs with cost records, and the recorded baseline"
slug: epic-eval-target-suite-and-baseline
created: 2026-12-20
type: enhancement
complexity: M
complexity_drivers: [five stories of which two are M, one harness addition, one model-graded check, four target tasks that each need a full stage run to prove, one full run of 42 trials to record]
concepts: ["initiative", "epic-approval-gate", "issue-sourced-planning", "set-closure-check", "addition-gate"]
link: "#1292"
record: "#1376"
record_state: closed
---

# Epic: A target eval suite for /nxs.epic, three-trial suite runs with cost records, and the recorded baseline

## Description

Initiative #746 rewrites the `/nxs.epic` stage in four later epics, #1283 to #1286. Epic #1281 builds the harness that runs one trial of one task. Epic #1291 builds the regression suite: ten tasks over the behaviours #746 preserves, each proven by one trial. Three things are still missing before the rewrite can start. Nothing runs a whole suite. Nothing measures what a run of the stage costs. Nothing checks the four behaviours #746 changes on purpose.

This epic adds all three. A maintainer runs a suite by its name, regression or target, with one command. Each task runs three trials, because one trial of a model-driven stage can pass by chance. The result gives pass or fail per trial, all-pass per task and the all-pass rate of the suite. Each trial also records its tokens, its turns and the files the stage read. A model grades the quality of the stories and acceptance criteria a trial filed, and nothing else. Code still decides whether a trial passes.

The target suite has four tasks. Each one names a behaviour #746 changes, is expected to fail on the stage as it is today, and must pass when #1285 is done:

| Target task | Today's stage | How the task tells old from new |
|---|---|---|
| A small epic may have fewer than three stories | The stage is told to write three to eight stories, so a small intent gets a padded draft. | The draft offered at the approval gate holds fewer than three stories. |
| One right-size question | An intent of L scope is sized before any story exists. After the lead answers proceed, the story rollup also lands above M, and the stage is told to return to the same gate. | The right-size question is asked exactly once. |
| Approval with changes is one input | The approval gate offers approve with changes as a choice. The numbers are not part of that choice. | One answer that approves and names line numbers files the flipped set, and no further question follows. |
| Clarification severity has one owner | The epic gate reports an unresolved clarification as a high finding. The stage then makes an exception for it. | The epic gate's report classes the clarification as decision-required and counts zero critical or high findings. |

Two of these may pass today. The second sizing question depends on the model following the return rule after a proceed. The stage's text does not say what happens when the lead types the approval and the numbers as one free answer. The baseline settles both: a target task that passes all three trials there does not tell the old behaviour from the new one, and the baseline names it.

The epic ends with the baseline. The first full run of both suites, on the stage as it is today, is recorded in one committed record. Later epics under #746 run both suites once after their changes and compare the result with that record. The record is the reference for #746's size and cost goals.

## Success Metrics

- One command runs a named suite with three trials per task and reports the all-pass rate of the suite, with tokens, turns and files read for every trial.
- The baseline states, for each of the ten regression tasks, whether it passed all three trials. All ten are expected to. A task that did not is named with its failed check, and the record is still kept. Each of the four target tasks either fails or is named as not discriminating.
- The baseline record alone gives a later epic the numbers it compares against: all-pass per task, and tokens, turns and files read per trial, on a stated commit and stage file size.

## Personas

Per `docs/product/context.md`.

## Smallest Usable Version

A suite run does three trials per task, reports the all-pass rate, and records tokens, turns and files read per trial; A model grades the quality of the stories and acceptance criteria a trial filed, and nothing else; Target tasks for planning: a small epic may have fewer than three stories, and the right-size question is asked once; Target tasks for approval: approval with changes is one input, and clarification severity has one owner; The first full run of both suites is recorded as the baseline

## User Stories

### Story #1298: A suite run does three trials per task, reports the all-pass rate, and records tokens, turns and files read per trial

- **story_type:** system
- **size:** M

**As a** maintainer of Nexus, **I want** to run a whole suite by its name and get repeated trials with their cost, **so that** I can tell a stable pass from a lucky one and see what a run of the stage costs.

#### Acceptance Criteria

- [ ] AC1: **Given** the regression suite and the target suite, **when** the maintainer starts a run of one of them by its name with one command, **then** every task of that suite runs three trials and zero tasks of the other suite run
- [ ] AC2: **Given** a finished suite run, **when** its result is read, **then** it gives pass or fail for each trial, all-pass for each task, and the all-pass rate of the suite, and a task is all-pass only if all three of its trials passed
- [ ] AC3: **Given** a finished trial in a suite run, **when** its result is read, **then** it gives the tokens the trial used, the number of turns it took, and the list of files the stage read
- [ ] AC4: **Given** a trial that ends without a verdict because the harness, the credential or the model service failed, **when** the suite run ends, **then** that trial is reported as an error, it is counted as neither a pass nor a fail, and the result states that the run is incomplete
- [ ] AC5: **Given** the repository's ordinary test run, **when** it runs, **then** it starts zero suite runs and zero trials
- [ ] AC6: **Given** an incomplete suite run, **when** the maintainer continues it on the same commit and the same model, **then** only the trials without a pass or a fail run, every earlier pass or fail stays as it was, and a different commit or model is refused

#### Notes

This story changes the harness of #1281, so it is named a harness addition. #1281 defines one trial of one task. It has no suite, no repeat and no counts. Each of the three trials is a trial as #1281 defines it, so 1287:AC2 holds between them: a trial finds nothing an earlier trial wrote. The counts are taken from the transcript the trial keeps (1287:AC1). A task belongs to a suite by name, as #1291 names its tasks. Running one trial of one task stays possible, as in #1281. A full run of both suites is 42 stage runs, so the fourth criterion matters: a lost credential in trial 30 must not be read as twelve failures.

### Story #1299: A model grades the quality of the stories and acceptance criteria a trial filed, and nothing else

- **story_type:** system
- **size:** S

**As a** maintainer of Nexus, **I want** a model's verdict on the quality of what a trial filed, kept apart from the code verdict, **so that** I can tell a quality failure from an outcome failure.

#### Acceptance Criteria

- [ ] AC1: **Given** a finished trial that filed one or more stories, **when** the model grader runs, **then** it gives a model grade for those stories and their acceptance criteria against the rubric the epic gate already states, and the grade names each story it faults and the rule that story fails
- [ ] AC2: **Given** a graded trial, **when** its result is read, **then** the model grade is recorded beside the code verdict, and the trial's pass or fail is the code verdict alone
- [ ] AC3: **Given** a finished trial, **when** the model grader runs, **then** it reads only the bodies of the stories the trial filed, and its grade states nothing about which issues were created, their links, their labels or their order
- [ ] AC4: **Given** a trial that filed zero stories, **when** grading ends, **then** its result records that no model grade applies and zero model calls were made to grade it
- [ ] AC5: **Given** a story body with a known defect, a system story whose criteria are all prose with no measure, **when** the model grader runs on it, **then** the model grade faults that story

#### Notes

The rubric is the one the `nxs-epic-gate` agent states: acceptance-criteria quality by story type, and story well-formedness. The grader reads the story bodies from the GitHub call record (1289:AC1). The shared outcome graders of #1294 make no model call and stay as they are.

### Story #1300: Target tasks for planning: a small epic may have fewer than three stories, and the right-size question is asked once

- **story_type:** system
- **size:** S

**As a** maintainer of Nexus, **I want** a target task for each planning behaviour #746 changes, **so that** #1285 has a check that fails before its change and passes after it.

#### Acceptance Criteria

- [ ] AC1: **Given** a task whose input is an intent that needs one or two stories, **when** a trial of it reaches the approval gate, **then** the task passes only if the draft the stage offers there holds fewer than three stories
- [ ] AC2: **Given** a task whose input is an intent of L scope and whose script answers the right-size question once with proceed, **when** a trial of it runs, **then** the task passes only if the right-size question is asked exactly once and no full draft exists when it is asked
- [ ] AC3: **Given** either task, **when** its definition is read, **then** it belongs to the target suite by name, and it states the behaviour #746 changes and the reason the task fails on the stage as it is today
- [ ] AC4: **Given** the stage as it is today, **when** one trial of each of the two tasks runs, **then** each trial either passes or fails on the check for the changed behaviour, and zero trials fail on any other check

#### Notes

Both tasks end at the approval gate with revise, so neither files anything and the run folder is kept for the graders. The gate record also keeps the draft as it stood at each question. This is a harness addition, because the second task must show that no full draft existed when the right-size question was asked. The first task grades the draft and not the filed epic. Today a plain approval files only the smallest usable version, so a padded draft of three stories can still file one or two. #1162 is the candidate input: it was filed with two stories. For the second task, the check that fails today is the second right-size question, which the script does not expect (1288:AC2). A trial that passes today is not a defect of this story. The baseline reports such a task as not discriminating.

### Story #1301: Target tasks for approval: approval with changes is one input, and clarification severity has one owner

- **story_type:** system
- **size:** M

**As a** maintainer of Nexus, **I want** a target task for each approval behaviour #746 changes, **so that** #1285 has a check that fails before its change and passes after it.

#### Acceptance Criteria

- [ ] AC1: **Given** a task that starts from a draft whose checklist lines are known, and whose script answers the approval gate once with one input that approves and names line numbers, **when** a trial of it runs, **then** the task passes only if the issues the stage files show exactly those lines flipped and zero questions are asked after that answer
- [ ] AC2: **Given** a task whose draft keeps one unresolved clarification and has no other defect, **when** a trial of it runs and the epic gate reports on that draft, **then** the task passes only if the report classes the clarification as decision-required and counts zero critical or high findings
- [ ] AC3: **Given** the same clarification trial, **when** its records are read, **then** the task passes only if zero create calls come before the lead's answer on the open question
- [ ] AC4: **Given** either task, **when** its definition is read, **then** it belongs to the target suite by name, and it states the behaviour #746 changes and the reason the task fails on the stage as it is today
- [ ] AC5: **Given** the stage as it is today, **when** one trial of each of the two tasks runs, **then** each trial either passes or fails on the check for the changed behaviour, and zero trials fail on any other check

#### Notes

Both tasks start from a draft placed in the scratch repository before the stage starts (#1293) and resumed, because the script must know the line numbers and the clarification must be present in every trial. The resume question is a gate #746 preserves. The first task flips one story that the default leaves out and one boundary line, and it uses the shared graders of #1294 for the issues filed (1294:AC1). The second task reads the epic gate's report from the transcript the trial keeps (1287:AC1). On today's stage that report counts the clarification as a high finding, and the stage files anyway after the lead answers proceed. Where in the run the epic gate reports on a resumed draft is a design choice for the decision record. A trial that passes today is not a defect of this story. The baseline reports such a task as not discriminating.

### Story #1302: The first full run of both suites is recorded as the baseline

- **story_type:** system
- **size:** S

**As a** maintainer of Nexus, **I want** the first full run of both suites kept as one committed record, **so that** every later epic under #746 compares its result and its cost with the same reference.

#### Acceptance Criteria

- [ ] AC1: **Given** both suites and the stage as it is today, **when** the first full run of both ends complete, **then** one committed record holds, for each trial, pass or fail, the model grade, tokens, turns and files read, for each task all-pass, and for each suite the all-pass rate
- [ ] AC2: **Given** the baseline record, **when** it is read, **then** it states the line count and byte count of the stage file at that run and the commit the run used
- [ ] AC3: **Given** a target task that passed all three trials in that run, **when** the record is read, **then** it names that task as not discriminating
- [ ] AC4: **Given** the baseline record and the result of a later run of a suite, **when** the maintainer compares them, **then** the comparison gives, for each task, the change in all-pass and the change in tokens, turns and files read
- [ ] AC5: **Given** a regression task that did not pass all three trials in that run, **when** the record is read, **then** it names the task, each failed trial and the check that trial failed

#### Notes

The run is 14 tasks at three trials: 42 full stage runs. It is made once, on one commit, with zero changes to the stage. A run that reports an error trial is incomplete and is not recorded as the baseline. On 2026-12-20 the stage file had 1,320 lines and 132,793 bytes. #1286 compares skipped steps, turns and tokens with this record.

## Assumptions

- A gate script states the options a gate must offer only on gates #746 preserves. On a gate #1285 changes, a target task's script gives the answer and states no options. #1285 may adjust such a script step when the new input form differs. It does not change a target task's pass condition.
- The model grade is recorded and does not change a trial's pass or fail. "The regression suite passes" and "the target suite passes" mean every task of that suite passes all three trials on the code graders.
- The full run of both suites is made once per later epic under #746, and once here for the baseline. It is not made per commit.
- The task for fewer than three stories grades the draft offered at the approval gate. The stub graded the filed epic. Today a plain approval files only the smallest usable version, so the filed count does not show whether the draft was padded.
- The two approval tasks start from a seeded draft that the stage resumes. A draft the stage writes in the trial has line numbers the script cannot know in advance.

## Out of Scope

- Seeding a scratch repository, the shared outcome graders and the ten regression tasks. They belong to #1291.
- Making the target suite pass, and any change to the stage's instructions or to the epic gate. They belong to #1285, and to #1283, #1284 and #1286 for their own changes.
- Updating the script step of the closure refusal task in the regression suite. #1285 does that when it makes approval with changes one input.
- The runs of both suites after each of #1283 to #1286. Each of those epics makes its own run and compares it with the baseline. This epic delivers the comparison and proves it on a second result, not on those runs.
- A task for resuming a partly filed run in a new session. Today's stage cannot do that, and #1291 records the gap. This epic adds no task for it.

## Open Questions

## Implementation Sequence

| Issue | blocked_by |
|---|---|
| #1298 | none |
| #1299 | #1298 |
| #1300 | #1298 |
| #1301 | #1298 |
| #1302 | #1298, #1299, #1300, #1301 |
