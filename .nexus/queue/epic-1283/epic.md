---
feature: "Epic Stage"
feature_issue: "#1280"
feature_path: docs/features/epic-stage
epic: "Make delegated components authoritative in /nxs.epic"
slug: epic-delegated-components-authoritative
created: 2026-12-20
type: enhancement
complexity: M
complexity_drivers: [six stories of which one is M, five stories edit the same instruction file, ten spec files assert on that file's text, one full run of both eval suites to prove the result]
concepts: ["scope-razor", "epic-approval-gate", "scope-provenance", "cut-gate", "derived-filing-body", "razor-enforcement", "citation-check"]
link: "#1283"
record: "#1387"
record_state: closed
---

# Epic: Make delegated components authoritative in /nxs.epic

## Description

The `/nxs.epic` stage's instructions are one file of 1,320 lines and 132,793 bytes. The file repeats rules that another component already owns. It explains the razor's rules again at each step that applies them. It describes asset handling in eleven places. It says that nothing is committed in 12 places, and that nothing is created or filed before a choice in 27 places. It also carries notes on shapes the stage no longer produces. When a rule is written in two places, the two copies can come to disagree, and every run of the stage reads both.

This epic edits those instructions so that each rule has one owner. Where the razor applies, the stage states the action and the command to run, and leaves the rule to the razor. Each step of asset handling is stated in one place. The no-commit and no-write-before-approval invariants are stated once, in one block near the top. Historical rationale and commentary on superseded shapes move to design documentation that the stage does not read. A check in the ordinary test run compares every command flag the stage names with the executable.

The change preserves behaviour. Every gate stops in the same place with the same choices, and the stage files the same issues. The proof is not an assertion on the new text. The proof is the regression suite of #1291, run as #1292 defines, passing after the edits, and the comparison with the baseline of #1292, which also shows how much smaller the file became. This is the first epic under #746 that changes the stage's instructions.

## Success Metrics

- After the edits, every task of the regression suite passes all three trials on the code graders.
- The stage's instruction file is smaller than the baseline's 1,320 lines and 132,793 bytes in both counts, and the result is reported against the restated target of 730 to 860 lines.
- Each razor rule, each step of asset handling and each planning invariant is stated in exactly one place. A step that stops the run still gives its own stop instruction.

## Personas

Per `docs/product/context.md`.

## Smallest Usable Version

The stage calls the razor at each step instead of restating its rules; Asset handling in the stage follows the lifecycle the asset contract defines; The no-commit and no-write-before-approval invariants are stated once; Historical rationale and superseded-shape commentary move out of the stage into design documentation; Every command flag the stage names is checked against the executable; Both suites run once after the edits, and the comparison with the baseline shows the regression suite passing and the stage file smaller

## User Stories

### Story #1303: The stage calls the razor at each step instead of restating its rules

- **story_type:** system
- **size:** M

**As a** maintainer of Nexus, **I want** the stage to say what to do at each step where the razor applies and to leave the rule to the razor, **so that** a razor rule is written once and the stage cannot disagree with it.

#### Acceptance Criteria

- [ ] AC1: **Given** the stage's instructions after the change, **when** a maintainer reads the five steps where the razor applies, **then** each step states the action and the command to run and names the razor as the owner of the rule: materialize the source text, check the draft, render the offer, validate the selected set, and derive the clean body
- [ ] AC2: **Given** the passages this story's Notes list as razor restatements, **when** the stage's instructions are read after the change, **then** each listed passage is removed or cut down to the action and the command, and zero listed passages still explain why a razor rule exists
- [ ] AC3: **Given** the changed instructions, **when** one trial runs of the declined approval task and one of the closure refusal task, **then** both trials pass
- [ ] AC4: **Given** the repository's ordinary test run, **when** it runs on the changed instructions, **then** it passes, and zero tests that assert a gate, a stop or a command of the stage were deleted to make it pass

#### Notes

Passages that carry razor rules today, by line in the stage file at commit a5165739: the scope convention (63-72, 728 bytes), source text and labelling in Phase 4 (731-741, 1,955 bytes), the epic gate (765-790, 2,598 bytes), the checklist and the approved set in Phase 5 (843-957, 12,122 bytes), the derived filing body at the start of Phase 6 (959-983, 3,110 bytes), and the comments in the document template (1218-1258). That is about 190 lines and 20,500 bytes. The file names the razor 18 times, 16 of them with a section number. The razor allows a short phrase beside a template heading, so those comments may stay. The two tasks in the third criterion are the ones of 1296:AC2 to 1296:AC4, each run as one trial (1287:AC1). One spec file reads the stage's text in eleven places to check razor wording. Where it pins a removed restatement, it changes to check that the stage names the razor at that step.

### Story #1304: Asset handling in the stage follows the lifecycle the asset contract defines

- **story_type:** system
- **size:** S

**As a** maintainer of Nexus, **I want** each step of asset handling stated in one place, **so that** the stage and the asset contract cannot describe the same step differently.

#### Acceptance Criteria

- [ ] AC1: **Given** the six points of the asset lifecycle, **when** the stage's instructions and the asset contract are read together after the change, **then** each point is stated in exactly one of the two: check, persist resume state, disclose at approval, rewrite, assert, and report
- [ ] AC2: **Given** a point the asset contract states, **when** the stage reaches that point, **then** the stage's instructions give the action to take there and zero explanation of how an issue artifact works
- [ ] AC3: **Given** the changed instructions, **when** one trial of the assets task runs, **then** it passes: the approval gate names the file and who can see it before any create call, and the file is attached only after its issue exists

#### Notes

Today 22 lines of the stage file mention assets, in eleven places: lines 30, 104-111, 132-136, 729, 743, 821-822, 919-923, 973, 1062-1068, 1148 and 1172. The asset contract states five steps: intake, draft, digest, file with local paths, attach. It does not state two of the six points #746 lists: keeping the intake result for a resumed run, and the completion report. The decision record chooses whether those two stay in the stage or move into the contract. `/nxs.decision-record` and `/nxs.hld` load the same contract. The task in the third criterion is the one of 1297:AC3 and 1297:AC4. No regression task resumes a draft that declared assets.

### Story #1305: The no-commit and no-write-before-approval invariants are stated once

- **story_type:** system
- **size:** S

**As a** maintainer of Nexus, **I want** the stage's planning invariants in one block that the phases refer to, **so that** an invariant is changed in one place and a phase cannot weaken it by wording it differently.

#### Acceptance Criteria

- [ ] AC1: **Given** the stage's instructions after the change, **when** a maintainer reads them from the top, **then** one block before the first phase states that planning commits nothing and that nothing is written to GitHub before the lead's explicit choice at a gate
- [ ] AC2: **Given** the statements of those invariants outside that block, 12 of no-commit and 27 of nothing created or filed, **when** the instructions are read after the change, **then** each is removed or replaced by a reference to the block, unless the statement is the instruction of its own step
- [ ] AC3: **Given** the changed instructions, **when** one trial runs of the declined approval task and one of the intent reference task, **then** both pass, and the reference task's record shows zero create calls before the approval answer
- [ ] AC4: **Given** the six places where the stage marks a mandatory stop today, **when** the changed instructions are read, **then** all six are still marked as mandatory stops, each in the same phase with the same options

#### Notes

No-commit statements today: lines 27, 41, 43, 85, 132, 497, 688, 689, 719, 721, 923 and 1173. Statements that nothing is created or filed: lines 110, 113, 121, 135, 147, 169, 170, 255, 259, 334, 338, 341, 474, 485, 487, 551, 682, 743, 776, 917, 919, 923, 971, 986, 997, 1050 and 1112. A statement is the instruction of its own step when it tells the stage what to do at a stop: a gate that waits for a choice, or a non-zero exit that ends the run with nothing filed. Those stay where they are. The tasks in the third criterion are the ones of 1296:AC2 and 1295:AC1, and the check on create calls is 1294:AC5. The six mandatory-stop marks are at lines 299, 316, 366, 367, 792 and 796: the right-size gate, the sharpness gate, the two rows of the sizing table, the approval digest and the open-questions gate. Some lines listed here also fall inside a range that another story lists. On such a line this story edits only the invariant statement, and the other story edits its own rule. Lines 41 and 43 are the exception: the fourth story removes them, and the block of this story carries what they state.

### Story #1306: Historical rationale and superseded-shape commentary move out of the stage into design documentation

- **story_type:** system
- **size:** S

**As a** maintainer of Nexus, **I want** the stage's instructions to hold only what a run acts on, **so that** a run does not read the history of the stage and a maintainer still finds that history.

#### Acceptance Criteria

- [ ] AC1: **Given** the passages this story's Notes list, **when** the stage's instructions are read after the change, **then** zero of them remain in the instructions
- [ ] AC2: **Given** a passage this story removed, **when** a maintainer looks for it, **then** one design document in the repository's documentation holds it under the name of the phase it came from, and zero instructions of the stage load or link that document
- [ ] AC3: **Given** the changed instructions, **when** one trial of the intent reference task runs, **then** it passes

#### Notes

Passages to move, by line at commit a5165739: the notes on the shape of the epic document compared with the earlier one (1267-1275, about 2,100 bytes), the paragraph on why a discovery's decisions are written twice (569), the reference to a draft written by an older version of the stage (216), the two references to a success metric of an earlier epic (761, 986), and the sentences in the opening section that say what the stage no longer does (41-45). The file has 26 lines longer than 600 bytes, and most of that length is explanation. A sentence stays when it tells the stage what to do in a case the step does not spell out. A sentence moves when it only says why the step was designed that way. The documentation tree has no design document for a stage today, so the decision record names where this one lives. The task in the third criterion is the one of 1295:AC1.

### Story #1307: Every command flag the stage names is checked against the executable

- **story_type:** system
- **size:** S

**As a** maintainer of Nexus, **I want** the test run to fail when the stage names a flag the executable does not accept, **so that** the stage's commands cannot differ from the executable without anyone noticing.

#### Acceptance Criteria

- [ ] AC1: **Given** an instruction that gives a command a flag the executable does not accept for that command, **when** the repository's ordinary test run runs, **then** it fails and names the file, the line, the command and the flag
- [ ] AC2: **Given** the usage note of the resolver command, **when** its usage line and its option descriptions are compared with the executable's own usage, **then** all three name the same flags
- [ ] AC3: **Given** the stage's instructions and every skill and agent they load, **when** the check runs after this epic's edits, **then** it reports zero flags the executable does not accept
- [ ] AC4: **Given** a passage that describes a command's flags, output or exit codes in words the executable's own usage already gives, **when** the stage's instructions are read after the change, **then** the passage is cut down to the call and what the stage does with each result

#### Notes

The stage file holds 62 command invocations of 25 distinct commands and names 44 distinct flags. An existing check already fails the test run when a shipped component names a command the executable does not declare. It does not look at flags. The mismatch #746 cites no longer exists: at commit a5165739 the resolver's usage note and the executable both name `--root`, and no stage loads that note. The second criterion keeps it that way. The fourth criterion does not reach Phase 6: the filing commands there belong to #1284.

### Story #1308: Both suites run once after the edits, and the comparison with the baseline shows the regression suite passing and the stage file smaller

- **story_type:** system
- **size:** S

**As a** maintainer of Nexus, **I want** one run of both suites on the edited stage, compared with the baseline, **so that** I know the edits kept the stage's behaviour and I can see what they saved.

#### Acceptance Criteria

- [ ] AC1: **Given** the edits of the other five stories on one commit, **when** the regression suite runs once with three trials per task, **then** every regression task passes all three trials on the code graders
- [ ] AC2: **Given** the target suite run once on the same commit, **when** its result is compared with the baseline, **then** the kept comparison names every target task whose all-pass value differs from the baseline
- [ ] AC3: **Given** the kept comparison, **when** it is read, **then** it gives the line count and byte count of the stage's instruction file beside the baseline's 1,320 lines and 132,793 bytes, both counts are lower, and it states whether the line count is inside the restated target of 730 to 860 lines
- [ ] AC4: **Given** a line count above 860, **when** the kept comparison is read, **then** it names each phase of the stage still longer than its share of the target and the later epic under #746 that owns that phase

#### Notes

This story uses what #1292 delivers and builds none of it: the suite run by name (1298:AC1), all-pass per task (1298:AC2), the baseline's file size (1302:AC2) and the comparison (1302:AC4). That comparison gives all-pass, tokens, turns and files read per task. It does not give the change in file size, so this story reads the two sizes and writes them into the kept comparison. One run of both suites is 42 stage runs. The target of 730 to 860 lines is #746's 550 to 650 lines scaled from 993 lines to 1,320. In bytes the same share is about 73,500 to 87,000. Phases 0 to 2b hold 62,000 bytes of intake, feature and decomposition rules, and Phase 6 holds 21,000 bytes of filing steps. This epic's stories do not reduce those, so the line count may stay above 860 until #1284 and #1286 are done. The fourth criterion covers that case.

## Assumptions

- The edits preserve behaviour. No gate, stop, refusal, command or filed issue of the stage changes.
- "The regression suite passes" means every regression task passes all three trials on the code graders, as #1292 defines. The full run of both suites is made once for this epic, on the commit that ships. It is made again only when a file that ships changes after it, or once more when the lead orders it after a failed trial that the edits do not explain. Before that run, a story checks its own edit with single trials.
- The size target is #746's target scaled to today's file. #746 wrote 550 to 650 lines when the file had 993.
- Ten spec files read the stage's text and assert on it. They keep passing, or change where they pin a removed restatement. The Codex skills are generated from the same authored files and need no edit of their own.
- Each change to the stage's instructions ships with a version increase and a changelog entry that says the stage's behaviour is unchanged, as the repository's release rule requires.

## Out of Scope

- The command that files an approved draft, and every filing step of Phase 6. They belong to #1284.
- Changes to planning behaviour: the story count, one right-size gate, clarification severity and approval with changes as one input. They belong to #1285.
- Splitting the stage into step files, loading only the selected mode, and moving any text into a step file. They belong to #1286.
- Any stage other than `/nxs.epic`, and any change to what the razor or the asset contract requires. A contract may gain the wording of a step this epic moves into it.
- Building or changing the harness, the suites or the baseline. They belong to #1281, #1291 and #1292.

## Open Questions

## Implementation Sequence

| Issue | blocked_by |
|---|---|
| #1303 | none |
| #1304 | none |
| #1305 | none |
| #1306 | none |
| #1307 | none |
| #1308 | #1303, #1304, #1305, #1306, #1307 |
