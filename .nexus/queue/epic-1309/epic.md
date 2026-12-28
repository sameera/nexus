---
feature: "Epic Stage"
feature_issue: "#1280"
feature_path: docs/features/epic-stage
epic: "One tested command, nexus epic-file, files an approved epic draft"
slug: epic-file-command
created: 2026-12-20
type: enhancement
complexity: M
complexity_drivers: [six stories of which three are M, one new command on the GitHub write path, four stories extend the first and do not depend on each other, every filer and checker the command needs already exists and has its own specs, no change to the stage and no eval run]
concepts: ["backlog-stub", "epic-issue-filing", "issue-artifact-assets", "draft-ordering-block", "planning-run-folder", "derived-filing-body", "resumable-batch-filing"]
link: "#1309"
record: "#1395"
record_state: closed
---

# Epic: One tested command, nexus epic-file, files an approved epic draft

## Description

After the lead approves an epic draft, the `/nxs.epic` stage files the draft by hand. Phase 6 of the stage tells the model to derive the clean body, copy issue numbers between two files, transcribe each story into its own work item, translate the dependencies, attach the assets, write the feature navigation, file the deferral stub and remove the run folder. Every one of these steps is clerical. A model can drop a step or do it wrongly, and no spec can show that it did. The same holds for the mechanical part of "Applying the approved set", where the model edits the draft to match the lines the reviewer flipped.

This epic builds one command, `nexus epic-file`, that does all of that work as tested code. The command takes an approved draft in its run folder and the numbers the reviewer selected. It applies the selection to the draft, files the epic and its stories, files what belongs around them, and returns one result that names what it filed and whether the filing is complete. When a run stops partway, the same command run again finishes the filing and files nothing twice. That also holds when the repeat starts in a new process that has only the run folder. The command composes the epic filer, the story filer, the razor checker and the asset, feature, reading-list and run-folder commands that exist today. It rebuilds none of them.

The command changes nothing in the stage. The stage keeps filing by hand until #1310 makes it call the command. For that swap to need no change to an eval grader, the command makes the same GitHub creates in the same order as the stage makes today. The epic also carries one small repair of the story filer. Today that filer reads ordinary prose such as "story-level" in a filed body as a reference to a story, and ends a batch incomplete although every issue was filed. A command that composes the filer would report such a filing as incomplete on every repeat.

## Success Metrics

- One call of the command on an approved draft makes the GitHub creates the stage makes today for that draft, in the same order: the feature issue when one is owed, the epic, the stories, the deferral stub.
- A repeat of the command after a run stopped between any two steps creates zero issues a second time, also when the repeat starts in a new process. Creating one issue and saving its number is one step.
- Every filing step the stub's inventory lists as deterministic is done by the command and is covered by a spec that makes zero model calls. Zero files of the stage change.

## Personas

Per `docs/product/context.md`.

## Smallest Usable Version

The command files the epic and its stories from an approved draft; A repeat after a partial run files nothing twice, also from a new session; The command attaches assets, confirms the feature link and writes navigation where features are recorded in the docs tree; The command files the deferral stub and applies the floor for a deferral of one; The command applies the reviewer's selected numbers to the draft before filing; Ordinary prose in a filed body does not leave a filing incomplete

## User Stories

### Story #1311: The command files the epic and its stories from an approved draft

- **story_type:** system
- **size:** M

**As a** maintainer of Nexus, **I want** one command that files an approved draft as an epic issue and one issue per story, **so that** the filing is done by tested code and not by a model that copies text between files.

#### Acceptance Criteria

- [ ] AC1: **Given** an approved draft that records no epic issue, **when** the maintainer runs the command on it, **then** one epic issue is created and one story issue is created for each story in the draft, each story issue is a child of the epic, and zero filed bodies hold a provenance label or the ordering block
- [ ] AC2: **Given** an approved draft and the number of the open stub it was planned from, **when** the command runs, **then** zero epic issues are created, the stub's own issue receives the epic body, and the unplanned label is removed from that issue
- [ ] AC3: **Given** a draft whose ordering block says one story waits on another, **when** the command completes, **then** each story issue was created after every story it waits on, each story issue records its blockers by their issue numbers, and zero filed bodies still hold a reference that names a story only inside the filing batch
- [ ] AC4: **Given** a finished run of the command, **when** its result is read, **then** the result names the epic issue, every story issue, the sequence of the stories by issue number with what each waits on, and the completion state as complete or incomplete
- [ ] AC5: **Given** an approved draft, **when** the command's GitHub calls are read in order, **then** the creates are the epic and then the stories, and they match the creates the stage's own steps make for the same draft, in the same order

#### Notes

The last criterion is the constraint of the eval suites: 1289:AC3 fails a trial on a GitHub call that has no canned answer, and 1294:AC1 grades which issues were created and in what order. The specs of this epic prove it with the fake GitHub runner that the filers' own specs use. They do not use the harness of #1281. The fifth criterion covers the epic and the stories. The third story places the feature issue before the epic, and the fourth story places the deferral stub after the stories, so the full order is: feature issue when one is owed, epic, stories, deferral stub. A read call the command adds is allowed. #1310 then updates the canned answers of the affected tasks. Today the stage chooses the labels of each story from the repository's label list. Whether the command takes those labels as an input or files without them is a choice for the decision record. #746 tentatively writes the command as `nexus epic-file --draft <epic.md> --filed <selection>`.

### Story #1312: A repeat after a partial run files nothing twice, also from a new session

- **story_type:** system
- **size:** S

**As a** maintainer of Nexus, **I want** to run the same command again after a filing stopped partway, **so that** the filing is finished from what the run folder records and no issue exists twice.

#### Acceptance Criteria

- [ ] AC1: **Given** a run that stopped after the epic and some of the stories were created, **when** the command is run again on the same run folder from a new process, **then** zero epic issues are created, zero story issues are created for stories already filed, and each missing story is created once
- [ ] AC2: **Given** a draft that already records its epic issue, **when** the command runs with no terminal attached, **then** it continues with that epic and asks nothing
- [ ] AC3: **Given** a run that ends short of a complete filing, **when** its result is read, **then** the run folder still exists, the completion state is incomplete, and the result names each step that remains
- [ ] AC4: **Given** a run that ends with a complete filing, **when** the maintainer looks for the run folder, **then** it is gone, and the result was returned before the folder was removed
- [ ] AC5: **Given** a draft whose clean body fails its assertion, or a story whose criteria lack their IDs, **when** the command runs, **then** it makes zero GitHub writes, and the result names the body and the line that failed

#### Notes

"A new session" means a new process that has only the run folder. Today `nexus create-epic` on a draft that already has a link asks for confirmation on a terminal, and refuses when there is none. The story filer already skips the issues its own record shows as created. This story joins those two records, and the deferral stub recorded on the draft, into one repeat. The stage's own offer to finish a partly filed run, and the eval task that proves it, belong to #1310.

### Story #1313: The command attaches assets, confirms the feature link and writes navigation where features are recorded in the docs tree

- **story_type:** system
- **size:** M

**As a** maintainer of Nexus, **I want** the command to do the filing work that surrounds the issues, **so that** a filing is complete only when its assets, its feature and its navigation are in place too.

#### Acceptance Criteria

- [ ] AC1: **Given** a draft that declares assets, **when** the command files it, **then** each asset is attached only after the issue whose body names it exists, the local path in that body is replaced by the address of the attached file, and the result lists every declared asset that no body names
- [ ] AC2: **Given** a run whose feature has no feature issue yet, and the feature's name and statement supplied by the caller, **when** the command runs, **then** one feature issue is created and closed before the epic is created, and the epic names that feature issue
- [ ] AC3: **Given** a run whose epic or deferral stub is not listed by the feature issue after filing, **when** the command ends, **then** the completion state is incomplete, the result names the issue that is not listed, and the run folder is kept
- [ ] AC4: **Given** a repository that records features in the docs tree, **when** the command completes, **then** the feature's README links the epic issue by its address, and the features index gains one row only when this run made the feature new; and **given** a repository that records features as issues, **then** the command writes zero feature folders, READMEs and index rows, and changes no file outside the run folder except the settings file, where the filers save publishing choices the repository has not declared
- [ ] AC5: **Given** a run that consumes a discovery and the text of the decisions comment supplied by the caller, **when** the command completes, **then** that text is posted once as the marked decisions comment on the epic, and a repeat posts it zero further times

#### Notes

The command calls what exists: `nexus assets attach`, the `nexus feature-issue` steps for the work item, the close and the read-back, and the story filer for the feature issue's one-item batch. The README and index writes are new code, because today the model writes those files. A feature issue that is reused, open or closed, is left in its state. The assets task of the regression suite (1297:AC3, 1297:AC4) grades that the file is attached only after its issue exists, so the first criterion keeps that order. The stage still discloses the assets at the approval gate. That disclosure is not part of the command.

### Story #1314: The command files the deferral stub and applies the floor for a deferral of one

- **story_type:** system
- **size:** S

**As a** maintainer of Nexus, **I want** the command to file the asked-for stories the reviewer left out as one stub, **so that** deferred scope is recorded by the same tested call that files the epic.

#### Acceptance Criteria

- [ ] AC1: **Given** an approved set that leaves out one or more asked-for stories, **when** the command has created every story issue, **then** it creates one stub issue that carries the unplanned label, has no parent, names the originating epic by issue number, lists the titles of the stories left out, and holds zero acceptance criteria
- [ ] AC2: **Given** an approved set that leaves out only stories the drafting model added, or no story, **when** the command completes, **then** zero stub issues are created
- [ ] AC3: **Given** a draft planned from a stub whose own deferral counted one story, **when** the command completes, **then** zero stub issues are created, whichever stories the approved set leaves out
- [ ] AC4: **Given** a run that created the deferral stub and then stopped, **when** the command is run again, **then** zero further stub issues are created, and the result names the stub the earlier run created

#### Notes

The stub has the shape the stage's decomposition path gives a stub, so a later `/nxs.epic <number>` accepts it unchanged. The stub's one line that states the capability still unbuilt, and its S or M estimate, are judgment. The caller supplies them, or the decision record drops them. The stub is created after the stories, which keeps the order of creates the stage has today.

### Story #1315: The command applies the reviewer's selected numbers to the draft before filing

- **story_type:** system
- **size:** M

**As a** maintainer of Nexus, **I want** to give the command the numbers the reviewer typed at the approval gate, **so that** the filed set is computed by code from the checklist the reviewer read.

#### Acceptance Criteria

- [ ] AC1: **Given** a draft and a selection of numbers from the checklist `nexus razor-offer` prints for it, **when** the command runs, **then** the filed set is the ticked set with exactly the named lines flipped, for stories, model-added criteria, assumptions, out-of-scope items and reading-list pages alike, and an empty selection files the ticked set
- [ ] AC2: **Given** a selection that names a line already filed, leaves zero stories, leaves a story waiting on a story outside the set, or leaves more than seven reading-list pages, **when** the command runs, **then** it makes zero GitHub writes, leaves the draft unchanged, and the result names the refused numbers and the reason; for a set that is not closed it names both stories
- [ ] AC3: **Given** an accepted selection, **when** the command has applied it, **then** the draft holds zero stories, criteria, boundaries or order rows outside the filed set, and its smallest usable version line names exactly the filed stories
- [ ] AC4: **Given** a filed set that differs from the drafted set and a recorded complexity that is lower than the largest size among the filed stories, or higher with no stated driver that raises it, **when** the command runs, **then** it makes zero GitHub writes and the result names the complexity as the value to derive again
- [ ] AC5: **Given** a run that applied a selection and then stopped, **when** the command is run again with the same selection, **then** the selection is not applied a second time and the filed set is the one the first run computed

#### Notes

The closure check reads the ordering block as drafted, before any edit, as the razor requires. Deriving `complexity`, `complexity_drivers` and any banner again after the set changed is judgment and stays with the stage, as does a second run of the epic gate. The command only checks the result. The fifth criterion exists because the numbers name lines of the checklist as it was shown. After the draft is edited, the same numbers name other lines. #1285 passes the single input `approve 2,4` through to this command unchanged.

### Story #1316: Ordinary prose in a filed body does not leave a filing incomplete

- **story_type:** system
- **size:** S

**As a** maintainer of Nexus, **I want** the story filer to treat only a real batch reference as a reference, **so that** a filing in which every issue was created is reported as complete.

#### Acceptance Criteria

- [ ] AC1: **Given** a batch whose issues were all created and a filed body that holds ordinary prose such as "story-level", **when** `nexus create-story` ends, **then** it reports the batch as complete and that body is unchanged
- [ ] AC2: **Given** a filed body that names a sibling story by its reference in the batch, **when** `nexus create-story` ends, **then** the body names that sibling by its issue number, as it does today
- [ ] AC3: **Given** a filed body that holds a reference in the form the batch's own references have, and no story of the batch has that reference, **when** `nexus create-story` ends, **then** it reports the batch as incomplete and names the reference, as it does today

#### Notes

The lead's delegate decided on 2026-12-20 to carry this repair here, although the stub's planning notes call it a separate candidate outside this goal. The reason: the command composes this pass of the story filer, so it cannot honestly report "complete" while the defect stands. The defect ended two filings incomplete on 2026-12-20, because the body of #746 holds that word. The stub names two repairs: match the reference prefix in upper case only, or count only references shaped like the batch's own. The decision record chooses. This story touches the story filer only and waits on no other story.

## Assumptions

- The command is plain code, built test-first with ordinary specs. It needs no change to the stage and no eval run, and it does not wait for the edits of #1283.
- The command composes the filers, checkers and commands that exist, and rebuilds none of them. It files epics and stories into one repository, and refuses a setup that uses two until #1394 is fixed.
- The name `nexus epic-file` and its two flags are tentative. The decision record fixes the command's inputs and the form of its result.
- The caller supplies what takes judgment: the feature's name and statement, the text of the decisions comment, and, if the decision record keeps them, the labels of each story and the one line and estimate of the deferral stub.
- A read call that the command adds to what the stage makes today is allowed. The order of the creates is not allowed to change.

## Out of Scope

- Making the stage call the command: Phase 6 as one call, and the mechanical part of "Applying the approved set". They belong to #1310.
- The stage's offer to finish a partly filed run in a new session, the eval task that proves it, and the run of both suites after the change. They belong to #1310.
- The decomposition path of the stage: the initiative, the stubs, the decisions comments on stubs and the successors of an oversized stub.
- Moving the rationale of Phase 6 into the design document of #1283, and covering this command in the flag check of #1307. Both follow once the stage names the command, in #1310.
- Updating the canned answers of an eval task, and any change to a grader, a task or the harness. Canned answers belong to #1310. Graders stay as they are.

## Open Questions

## Implementation Sequence

| Issue | blocked_by |
|---|---|
| #1311 | none |
| #1312 | #1311 |
| #1313 | #1311 |
| #1314 | #1311 |
| #1315 | #1311 |
| #1316 | none |
