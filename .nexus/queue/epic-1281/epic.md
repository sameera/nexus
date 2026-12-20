---
feature: "Epic Stage"
feature_issue: "#1280"
feature_path: docs/features/epic-stage
epic: "Run /nxs.epic end to end in an eval harness with scripted gate answers"
slug: epic-eval-harness
created: 2026-12-20
type: enhancement
complexity: M
complexity_drivers: [four stories of which three are M, one new integration with an agent runtime, every GitHub call replaced by a fake, each trial isolated in its own repository and settings]
concepts: ["initiative", "backlog-stub", "epic-approval-gate", "issue-kind-classification", "resumable-batch-filing", "issue-sourced-planning", "publishing-config-resolution"]
link: "#1281"
record: "#1339"
record_state: closed
---

# Epic: Run /nxs.epic end to end in an eval harness with scripted gate answers

## Description

A maintainer who changes the `/nxs.epic` stage has no way today to check that the stage still behaves. The existing spec files check the text of the stage file. They do not run the stage. A change to the stage's instructions can therefore break a gate or a filing step and every spec still passes.

This epic builds a harness that runs the stage from start to finish with no person present. A task gives the harness an invocation, a script of gate answers and canned answers for GitHub. The harness runs one trial of that task in a scratch repository, answers each gate question from the script, and records every GitHub call the stage makes without sending any of them. A grader then reads what the trial kept: the transcript, the scratch repository, the gate record and the GitHub call record.

The epic ends when one task passes: a small, clear capability description, planned in intent mode and approved as drafted. That one task proves the two parts nobody has proved yet. The first is that scripted answers reach the stage's gates. The second is that the stage, and the Nexus commands it runs, use the fake in place of GitHub. The task suite and the baseline are built on this harness by #1282.

## Success Metrics

- One intent-mode task, approved as drafted, passes from invocation to completion report with no person answering and no request sent to GitHub.
- A trial fails when the stage asks a question the task's script does not expect, and when the stage skips a gate the script expects.
- After a passing trial, a grader can list every issue the stage tried to create, in order, from the trial's records alone.

## Personas

Per `docs/product/context.md`.

## Smallest Usable Version

A trial runs the stage in a fresh scratch repository with Nexus installed from the checkout; Each gate question is answered from the task's script, and an unexpected question fails the trial; A fake gh records every GitHub call the stage makes and returns canned issue numbers; One intent-mode approve-all task passes, proving gate scripting and the fake gh

## User Stories

### Story #1287: A trial runs the stage in a fresh scratch repository with Nexus installed from the checkout

- **story_type:** system
- **size:** M

**As a** maintainer of Nexus, **I want** one trial to run the stage unattended in a repository and settings made for that trial alone, **so that** a result depends only on the task and on the stage text in my checkout.

#### Acceptance Criteria

- [ ] AC1: **Given** a task that names a stage invocation, **when** the maintainer starts a trial of it, **then** the stage runs until it ends with no person present, and the trial keeps the full transcript of the run
- [ ] AC2: **Given** two trials run one after the other, **when** the second trial starts, **then** it finds zero files, run folders or settings written by the first
- [ ] AC3: **Given** an uncommitted edit to the stage's instructions in the checkout, **when** a trial runs, **then** the stage follows the edited instructions
- [ ] AC4: **Given** a finished trial, **when** the maintainer inspects their own checkout and their own account settings, **then** the trial changed neither
- [ ] AC5: **Given** the repository's ordinary test run, **when** it runs, **then** it starts zero trials and makes zero model calls

#### Notes

After a trial ends, its scratch repository and its transcript stay readable, because graders read both.

### Story #1288: Each gate question is answered from the task's script, and an unexpected question fails the trial

- **story_type:** system
- **size:** S

**As a** maintainer of Nexus, **I want** every gate question answered from a script the task carries, **so that** the stage runs past its gates unattended and the trial also proves which gates fired.

#### Acceptance Criteria

- [ ] AC1: **Given** a task script that lists the gates it expects, in order, with an answer for each, **when** the stage asks the next expected gate's question, **then** the trial answers with the scripted answer and the stage continues
- [ ] AC2: **Given** the stage asks a question that is not the next one the script expects, **when** the question arrives, **then** the trial fails and its result names the question asked and the question expected
- [ ] AC3: **Given** a script that states the options a gate must offer, **when** the stage asks that gate with a different set of options, **then** the trial fails
- [ ] AC4: **Given** the stage ends without asking a gate the script expects, **when** the trial ends, **then** the trial fails and its result names the gate that never fired
- [ ] AC5: **Given** a finished trial, **when** a grader reads its gate record, **then** the record lists every question the stage asked, the options offered and the answer given, in the order asked

#### Notes

One stop of the stage can carry more than one question. In intent mode the approval stop asks the approval choice and the feature question together, so a script entry must be able to answer both.

### Story #1289: A fake gh records every GitHub call the stage makes and returns canned issue numbers

- **story_type:** system
- **size:** M

**As a** maintainer of Nexus, **I want** every GitHub call in a trial recorded and answered from canned data, **so that** a trial files nothing real and a grader can read exactly what the stage tried to file.

#### Acceptance Criteria

- [ ] AC1: **Given** a running trial, **when** the stage or a Nexus command the stage runs makes a GitHub call, **then** the call is recorded in order with its full arguments and any body it sent, and zero requests reach GitHub
- [ ] AC2: **Given** a task that supplies canned answers, **when** the stage creates an issue, **then** the stage receives the canned issue number and uses that number in its later calls
- [ ] AC3: **Given** a GitHub call the task supplies no canned answer for, **when** the stage makes it, **then** the trial fails and its result names the call
- [ ] AC4: **Given** a finished trial, **when** a grader reads its records, **then** the grader can tell, for each GitHub call, which gate answers came before it

#### Notes

The stage reads from GitHub before it writes: the feature listing, labels and issue types. A task's canned answers cover those reads as well as the creates.

### Story #1290: One intent-mode approve-all task passes, proving gate scripting and the fake gh

- **story_type:** system
- **size:** M

**As a** maintainer of Nexus, **I want** one complete task that passes on the stage as it is today, **so that** I know the harness works before anyone builds a suite on it.

#### Acceptance Criteria

- [ ] AC1: **Given** a task whose input is a small, clear capability description and whose script approves the draft as shown, **when** a trial of it runs, **then** the stage reaches its completion report and the trial passes
- [ ] AC2: **Given** the passing trial, **when** its GitHub call record is read, **then** it shows one epic issue created and one story issue created for each story the approval filed, with each story attached to the epic
- [ ] AC3: **Given** the passing trial, **when** its gate record is read, **then** every gate the script expects fired exactly once, in the scripted order
- [ ] AC4: **Given** the passing trial, **when** its GitHub call record is read, **then** it includes the calls made by the filing commands the stage ran, not only the calls the stage made itself
- [ ] AC5: **Given** the same task with the approval gate removed from its script, **when** a trial of it runs, **then** the trial fails at the approval question and the record shows zero issues created

#### Notes

The task passes against the stage as it is today. No stage instruction is changed to make it pass.

## Assumptions

- The harness runs the stage through the Claude Agent SDK. `claude plugin eval` and headless `claude -p` with prompts disabled were both ruled out.
- The harness is written in TypeScript and runs under Vitest, and a grader is a plain assertion over a trial's records.
- A script answers the gates. No simulated user is involved.
- No published document says that a fake `gh` placed first on `PATH` is used by the stage and by the commands it runs. The first task is the proof.
- A trial calls a real model, so it needs a credential, costs money and can give a different result on a second run.

## Out of Scope

- The suite of 10 to 15 tasks, the regression and target suites, three trials per task, the all-pass rate, the recorded tokens, turns and files read, and the baseline. They belong to #1282.
- Tasks for stub promotion, `--from`, `--discovery`, oversized scope, underspecified scope, resume, assets and a declined approval. They belong to #1282.
- Grading story and acceptance-criteria quality with a model. It belongs to #1282.
- Any change to the stage's instructions, its filing steps or its file layout. Those belong to #1283, #1284, #1285 and #1286.
- Running any stage other than `/nxs.epic` in the harness.

## Open Questions

## Implementation Sequence

| Issue | blocked_by |
|---|---|
| #1287 | none |
| #1288 | #1287 |
| #1289 | #1287 |
| #1290 | #1288, #1289 |
