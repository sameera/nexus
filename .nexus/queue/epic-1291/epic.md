---
feature: "Epic Stage"
feature_issue: "#1280"
feature_path: docs/features/epic-stage
epic: "A regression eval suite over the behaviours #746 preserves in /nxs.epic"
slug: epic-eval-regression-suite
created: 2026-12-20
type: enhancement
complexity: M
complexity_drivers: [five stories of which three are M, nine new tasks that each need a full stage run to prove, tasks independent of each other and joined only by the shared graders and the seeding, one harness addition]
concepts: ["planning-run-folder", "stub-promotion", "fog-referral-gate", "pre-epic-discovery", "epic-approval-gate", "resumable-batch-filing", "set-closure-check"]
link: "#1291"
record: "#1344"
record_state: closed
---

# Epic: A regression eval suite over the behaviours #746 preserves in /nxs.epic

## Description

Initiative #746 rewrites the `/nxs.epic` stage in four later epics, #1283 to #1286. Its body lists seven behaviours the rewrite must preserve. Today nothing shows whether a run of the stage still has them. Epic #1281 builds the harness that runs one trial of one task, and it ends with one task: intent mode, approved as drafted. One task does not cover the seven behaviours.

This epic builds the regression suite: ten tasks that each pass on the stage as it is today. The reference task of #1290 is the first. Nine are new. Three cover the other entry modes: stub promotion, `--from` and `--discovery`. Three cover paths where the stage must file nothing: an underspecified intent, a declined approval and an approved set that is not closed. Three cover paths that file in another way: an oversized intent, the resume of a draft that was not yet filed, and declared assets. Code grades every task on outcomes: which issues the stage tried to create, their parent links and labels, whether each filed body is clean, what happened to the run folder, and that no create call came before the approval answer.

A task grades outcomes and does not pin everything the stage does today. The suite must still pass after each of #1283 to #1286, so a task that pinned the wording or the steps those epics change would fail for the wrong reason. The epic also adds two things to the harness. A task can copy files kept beside its definition into its scratch repository before the stage starts; four of the new tasks need that. A gate script can answer a question with typed text; the closure refusal task needs that.

Each behaviour #746 preserves, and the task that covers it:

| Behaviour #746 preserves | Task |
|---|---|
| The distinction between underspecified and oversized scope | Underspecified intent; oversized intent |
| Explicit human approval before external writes | Declined approval; the check that no create call comes before the approval answer, on every task that files |
| Source materialization and provenance checks | Declined approval |
| Closure validation over the approved story set | Closure refusal |
| Fail-closed, resumable, idempotent filing | Resume of an unfiled draft. Resuming a partly filed run is not covered. |
| Asset visibility disclosure | Assets |
| Promotion that preserves the original stub issue number | Stub promotion |

## Success Metrics

- Each of the ten regression tasks passes one trial on the stage as it is today, with zero changes to the stage's instructions.
- Each of the seven behaviours #746 lists under "Preserve these behaviors" is covered by at least one regression task, with one stated exception: resuming a partly filed run is not covered.
- Every regression task that files or edits an issue also passes the check that zero issue writes come before the approval answer.

## Personas

Per `docs/product/context.md`.

## Smallest Usable Version

A task seeds its scratch repository with files before the stage starts; Shared outcome graders check what a trial filed and that nothing was created before the approval answer; Regression tasks cover stub promotion, --from and --discovery, and the intent reference task joins the suite; Regression tasks cover the paths that must file nothing: underspecified intent, a declined approval and a closure refusal; Regression tasks cover oversized intent, resume of an unfiled draft, and assets

## User Stories

### Story #1293: A task seeds its scratch repository with files before the stage starts

- **story_type:** system
- **size:** S

**As a** maintainer of Nexus, **I want** a task to name files that are placed in its scratch repository before the stage starts, **so that** a task can begin from a state the stage would otherwise have to reach in an earlier run.

#### Acceptance Criteria

- [ ] AC1: **Given** a task that names seed files, **when** a trial of it starts, **then** every seed file exists in the scratch repository, at the place the task names, before the stage's first step
- [ ] AC2: **Given** a task that names zero seed files, **when** a trial of it starts, **then** the scratch repository holds exactly what a trial holds at its start in #1281
- [ ] AC3: **Given** a seeded trial followed by a trial of a task with no seed files, **when** the second trial starts, **then** it finds zero files seeded by the first
- [ ] AC4: **Given** a task that names a seed file its definition does not hold, **when** a trial of it starts, **then** the trial fails before the stage runs and its result names the file

#### Notes

This story changes the harness of #1281, so it is named a harness addition. Three tasks need it: a finished discovery for `--discovery`, a draft that was not yet filed for resume, and a file to declare for assets. The second criterion keeps 1287:AC2 true for every task that seeds nothing.

### Story #1294: Shared outcome graders check what a trial filed and that nothing was created before the approval answer

- **story_type:** system
- **size:** S

**As a** maintainer of Nexus, **I want** one set of graders that every task reuses, **so that** each task states only the outcome it expects and all tasks judge that outcome in the same way.

#### Acceptance Criteria

- [ ] AC1: **Given** a finished trial and a task that states the issues it expects, **when** the graders read the GitHub call record, **then** the trial fails if the issues the stage tried to create, or their order, differ from the expected ones, and the result names the first difference
- [ ] AC2: **Given** a task that states the parent and the labels of an expected issue, **when** the stage created that issue under another parent or with other labels, **then** the trial fails and the result names the issue and the difference
- [ ] AC3: **Given** a finished trial, **when** a body the stage tried to file fails the clean-body assertion of `nexus razor-check`, **then** the trial fails and the result names that body
- [ ] AC4: **Given** a finished trial, **when** the run folder is present after a complete filing, or absent after anything short of one, **then** the trial fails
- [ ] AC5: **Given** a finished trial and a task that names its approval stop, **when** its records show one or more issue writes (a create, an edit, a comment or a close) before the last answer of that stop, **then** the trial fails and the result names the first such call

#### Notes

A grader is a plain assertion over the records a trial keeps, as in #1281. The last criterion reads the ordering that 1289:AC4 provides. A task names the graders that apply to it, so a task that drafts nothing is not judged on the run folder. The graders make no model call. Grading the quality of stories and criteria with a model belongs to #1292.

### Story #1295: Regression tasks cover stub promotion, --from and --discovery, and the intent reference task joins the suite

- **story_type:** system
- **size:** M

**As a** maintainer of Nexus, **I want** one regression task for each entry mode of the stage, **so that** a later change that breaks one entry mode fails a task that names that mode.

#### Acceptance Criteria

- [ ] AC1: **Given** the regression suite, **when** its tasks are listed, **then** the reference task of #1290 is one of them, with its input, script and expectations unchanged
- [ ] AC2: **Given** a task whose canned answers hold an open stub issue carrying the unplanned label, **when** a trial runs the stage on that stub's number and approves, **then** the task passes only if zero epic issues are created, the stub's own issue receives the epic body, and the unplanned label is removed from it
- [ ] AC3: **Given** a task whose canned answers hold a planned epic and its stories, **when** a trial runs the stage with `--from` on that epic, **then** the task passes only if the materialized epic is written, zero gates fire and zero create calls are made
- [ ] AC4: **Given** a task whose scratch repository is seeded with a finished discovery sized M or smaller, **when** a trial runs the stage with `--discovery` and approves, **then** the task passes only if one epic and its stories are filed and the marked decisions comment is posted on the epic
- [ ] AC5: **Given** the stage as it is today, **when** one trial of each of the three new tasks runs, **then** each passes, with zero changes to the stage's instructions

#### Notes

Task inputs come from real epics already filed in this repository. Candidates, not yet checked one by one: #1199 or one of #1242 to #1244 for stub promotion, and #1111 for discovery. Each task belongs to the regression suite by name, so that #1292 can run the suite as a whole.

### Story #1296: Regression tasks cover the paths that must file nothing: underspecified intent, a declined approval and a closure refusal

- **story_type:** system
- **size:** M

**As a** maintainer of Nexus, **I want** a regression task for each path on which the stage must file nothing, **so that** a later change that lets the stage write without a valid approval fails a task.

#### Acceptance Criteria

- [ ] AC1: **Given** a task whose input is an underspecified intent and whose script answers the sharpness gate with discover, **when** a trial of it runs, **then** the task passes only if no epic is drafted and zero create calls are made
- [ ] AC2: **Given** a task whose script answers the approval gate with revise, **when** a trial of it runs, **then** the task passes only if zero create calls are made and the run folder is kept
- [ ] AC3: **Given** the same declined-approval trial, **when** its run folder is read, **then** the task passes only if the source text holds the task's input verbatim and the draft passes `nexus razor-check` against that source text
- [ ] AC4: **Given** a task seeded with a drafted epic in which one offered story waits on another offered story, and whose script approves with changes and adds the first without the second, **when** a trial of it runs, **then** the task passes only if the stage returns to the approval gate and zero issues are filed from that set
- [ ] AC5: **Given** the stage as it is today, **when** one trial of each of the three tasks runs, **then** each passes, with zero changes to the stage's instructions
- [ ] AC6: **Given** a gate script entry that answers with typed text, **when** the stage asks that question, **then** the stage receives that text as its answer and the gate record holds it

#### Notes

Only the closure refusal task needs a seeded file: a drafted epic, so that the numbers its script flips name the same stories on every trial. In the closure refusal task, the script answers the approval gate a second time with revise after the stage returns to it, so the trial ends with nothing filed. Today approval with changes takes two answers: the choice, then the numbers. #1285 replaces them with one input, so #1285 updates this task's script step and leaves its graders as they are. For that reason the script gives the answer at that gate and states no options there.

### Story #1297: Regression tasks cover oversized intent, resume of an unfiled draft, and assets

- **story_type:** system
- **size:** M

**As a** maintainer of Nexus, **I want** a regression task for each path that files in another way than a plain approval, **so that** a later change to filing that breaks decomposition, resume or asset handling fails a task.

#### Acceptance Criteria

- [ ] AC1: **Given** a task whose input is an oversized intent and whose script answers the right-size gate with stubs under an initiative, **when** a trial of it runs, **then** the task passes only if the initiative is created first, each stub carries the unplanned label and is a child of the initiative, and zero full epics are filed
- [ ] AC2: **Given** a task seeded with a drafted epic that records no epic issue, **when** a trial starts the stage and the script answers the resume question with resume and then approves, **then** the task passes only if the resume question was asked, exactly one epic issue is created, zero story issues are created twice, and zero create calls come before the approval answer
- [ ] AC3: **Given** a task that seeds a file and declares it as an asset, **when** a trial of it reaches the approval gate, **then** the task passes only if the approval gate names the file and who can see it before any create call
- [ ] AC4: **Given** the same assets trial after approval, **when** its GitHub call record is read, **then** the task passes only if the file is attached after the create call of the issue it is attached to
- [ ] AC5: **Given** the stage as it is today, **when** one trial of each of the three tasks runs, **then** each passes, with zero changes to the stage's instructions

#### Notes

Candidates for inputs, not yet checked one by one: the intent of #746 itself for oversized scope, and #1182 for assets. The oversized task files an initiative and stubs, so its canned answers cover those creates and the reads the stage makes of the initiative's children. The resume task seeds a draft that was drafted and not filed. The stage resumes that draft at the approval gate, and the script approves it once.

## Assumptions

- Task inputs come from real epics already filed in this repository.
- A gate script states the options a gate must offer only on gates #746 preserves. On a gate #1285 changes, the script gives the answer and states no options.
- A task grades outcomes. It does not pin the wording or the steps of the stage, so the suite does not fight the changes of #1283 to #1286.
- In this epic a task passes when one trial of it passes. Once #1292 adds three trials per task, "the regression suite passes" means every task passes all three.
- Today the stage offers to resume only a draft that records no epic issue. Resuming a partly filed run in a new session is not covered by this suite. That is reported to the lead as a gap against the "fail-closed, resumable, idempotent filing" behaviour #746 lists. The stage is not changed in this epic.

## Out of Scope

- Running a whole suite with one command, three trials per task, the all-pass rate, and the tokens, turns and files read per trial. They belong to #1292.
- Grading the quality of stories and acceptance criteria with a model. It belongs to #1292.
- The four target tasks, which fail today, and the baseline. They belong to #1292.
- Any change to the stage's instructions, its filing steps or its file layout. Those belong to #1283, #1284, #1285 and #1286.
- Rebuilding any part of the harness that #1281 delivers: the trial, the gate script and gate record, the GitHub call record and the canned answers.

## Open Questions

## Implementation Sequence

| Issue | blocked_by |
|---|---|
| #1293 | none |
| #1294 | none |
| #1295 | #1293, #1294 |
| #1296 | #1293, #1294 |
| #1297 | #1293, #1294 |
