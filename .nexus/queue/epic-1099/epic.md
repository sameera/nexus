---
feature: "Unattended Epic Implementation"
feature_path: docs/features/unattended-implementation
epic: "nexus implement builds one story per session from a deterministically resolved epic"
slug: implement-one-session-per-story
created: 2026-11-29
type: enhancement
complexity: L
complexity_drivers: [replaces the build stage of nexus implement, commit checks move from the prompt into the command, claude and codex harness parity, resume and fix rounds must keep working]
concepts: ["unattended-epic-implementation", "harness-model-selection", "decision-record", "publishing-config-resolution", "retroactive-implementation", "nexus-pipeline", "implement-fix-loop"]
link: "#1099"
record: "#1106"
record_state: closed
---

# Epic: nexus implement builds one story per session from a deterministically resolved epic

> ⚠️ **Utilization risk:** assessed L (1–2 weeks). Fills the sprint with no slack for overruns. Watch for scope creep.

## Description

Today `nexus implement` builds every story of an epic in one long agent session. That session starts by loading the epic-resolve skill and running the resolver itself, then writes all the stories one after another on a single model. Two costs follow. The epic-resolve skill was 13% of measured usage, because it loads into those long sessions on the most expensive model even though the resolver it wraps is a deterministic command. And the one session carries every earlier story in its context while it writes the next, and writes all of the code on the same expensive model.

This epic moves both jobs into the command. The command resolves the epic itself before any session starts, and hands the resolved epic and its decision record number to the agent as facts. Then it builds the epic one story at a time: it starts a fresh session for each story in dependency order, on the implementing model, and checks that story's commit itself before it starts the next. Planning and fix rounds run on the stronger planning model; fix rounds move to it from the implementing model. The result is the same pull request at a lower cost, with each story written from a context that holds only that story.

## Success Metrics

- No session started by `nexus implement` loads the epic-resolve skill.
- Each story of an epic is written in its own session, and no session receives more than one story to build.
- Every story commit on the branch is checked by the command, not by the agent, before the next story starts.
- The share of usage attributed to the epic-resolve skill falls to near zero in the week after release.

## Personas

Per `docs/product/context.md`.

## Smallest Usable Version

nexus implement resolves the epic before any session starts; No stage or prompt loads the epic-resolve skill; nexus implement builds each story in its own session; The command checks each story's commit before the next story starts; Code is written on the implementing model, Sonnet by default

## User Stories

### Story #1100: nexus implement resolves the epic before any session starts

- **story_type:** system
- **size:** S

**As a** lead running `nexus implement`, **I want** the command to resolve the epic itself before any agent runs, **so that** no session spends model work on a deterministic step.

#### Acceptance Criteria

- [ ] **Given** a planned epic, **when** `nexus implement` runs, **then** the epic is resolved before the first agent session starts, and a resolution failure stops the run in preflight with the resolver's own diagnostic.
- [ ] **Given** the epic resolved, **when** any agent session starts, **then** its prompt states the resolved epic's path and the decision record's number as facts, and does not ask the agent to resolve the epic.
- [ ] **Given** a retroactive run with no decision record, **when** the planning session starts, **then** its prompt states the resolved epic's path and states that the epic has no record.

### Story #1101: No stage or prompt loads the epic-resolve skill

- **story_type:** system
- **size:** S

**As a** maintainer, **I want** every stage and every prompt to call the resolver command, **so that** resolving an epic never loads the skill into a session.

#### Acceptance Criteria

- [ ] **Given** the shipped stage commands, skills and `nexus implement` prompts, **when** they are searched for an invocation of the epic-resolve skill, **then** none is found, and each place that resolves an epic names the `nexus epic-resolve` command.
- [ ] **Given** a test over the shipped components, **when** a component is changed to invoke the skill again, **then** the test fails and names the component.

### Story #1102: nexus implement builds each story in its own session

- **story_type:** system
- **size:** M

**As a** lead, **I want** each story built in a fresh session, **so that** the agent writing a story is not carrying every earlier story in its context.

#### Acceptance Criteria

- [ ] **Given** an epic with several stories, **when** `nexus implement` builds it, **then** the command starts one session per story, in blocked_by order, and each session's prompt names only that story to build.
- [ ] **Given** a story whose session ends in the blocked outcome, **when** the command reads that outcome, **then** the run stops before the next story and reports what blocked the story.
- [ ] **Given** a re-run on a branch that already holds some story commits, **when** the command builds, **then** it starts sessions only for the stories still missing.
- [ ] **Given** the same epic, **when** the run uses the claude harness and when it uses the codex harness, **then** both build one story per session in the same order and stop on the same outcomes.

### Story #1103: The command checks each story's commit before the next story starts

- **story_type:** system
- **size:** M

**As a** lead, **I want** the command, not the agent, to decide whether a story is done, **so that** the run's guarantees do not depend on a prompt being followed.

#### Acceptance Criteria

- [ ] **Given** a story session that ended, **when** the command checks the branch, **then** the story counts as done only when exactly one new commit claims it with a Closes line naming that story and the declared test command exits 0.
- [ ] **Given** a story session that ended without a commit claiming the story, or with a failing suite, **when** the command checks, **then** the run stops on that story, names which condition failed, and starts no later story.
- [ ] **Given** a story that passed its check, **when** the next story starts, **then** the passing commit has already been published to the pull request.

### Story #1104: Code is written on the implementing model, Sonnet by default

- **story_type:** system
- **size:** S

**As a** lead, **I want** story sessions to run on a cheaper model by default while planning and fixes keep the stronger one, **so that** code-writing stops costing what judgment costs.

#### Acceptance Criteria

- [ ] **Given** no implementing model set by flag or settings, **when** a story session starts on the claude harness, **then** it runs on Sonnet.
- [ ] **Given** no planning model set, **when** the planning session or a fix round starts, **then** it runs on Opus.
- [ ] **Given** an implementing or planning model set by flag or settings, **when** the matching session starts, **then** it runs on that model, and the run reports which model each stage used and where the setting came from.

### Story #1105: The epic-resolve skill shrinks to a usage note

- **story_type:** system
- **size:** S

**As a** maintainer, **I want** the epic-resolve skill reduced to how to call the command, **so that** a session that does load it pays for a few lines instead of the whole design rationale.

#### Acceptance Criteria

- [ ] **Given** the shipped epic-resolve skill, **when** it is read, **then** it holds only the command's usage, its output and its exit codes, or the skill is no longer shipped.
- [ ] **Given** the rationale the skill held before, **when** the skill shrinks, **then** that rationale is still readable in the repository's documentation, so nothing the resolver guarantees is lost.

## Assumptions

- The stage commands that resolve an epic already call the `nexus epic-resolve` command, so story 2's change is confined to the `nexus implement` prompts and the places that name the skill.
- The analyze stage, the fix rounds' structure and the pull-request body keep their current behaviour; only the build stage changes shape.

## Out of Scope

- Building stories in parallel sessions; stories are built one at a time in blocked_by order.
- An agent that orchestrates subagents to build the stories; the command is the orchestrator.
- A default model for the codex harness; the codex harness keeps its configured model.

## Open Questions

## Implementation Sequence

| Issue | blocked_by |
|---|---|
| #1100 | none |
| #1101 | #1100 |
| #1102 | #1100 |
| #1103 | #1102 |
| #1104 | #1102 |
| #1105 | #1101 |
