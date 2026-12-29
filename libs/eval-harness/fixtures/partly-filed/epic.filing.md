---
epic: "Count the notes in the notes folder"
slug: count-notes
created: 2026-12-20
type: enhancement
feature: "Notes"
feature_path: docs/features/notes
complexity: S
complexity_drivers: [one new read-only command]
concepts: []
link: "#101"
---

# Epic: Count the notes in the notes folder

## Description

A developer can ask Acme Notes how many notes the notes folder holds, without listing the folder and counting by hand.

## Success Metrics

- The command prints the number of note files as one integer on one line.

## Personas

Per `docs/product/context.md`.

## Smallest Usable Version

Print the note count; Print the count for each sub-folder; Sort the sub-folder counts by size

## User Stories

### Story 1: Print the note count

- **story_type:** user
- **size:** S

**As a** developer who keeps notes in a terminal, **I want** to print how many notes I have, **so that** I know the size of my notes folder.

#### Acceptance Criteria

- [ ] AC1: **Given** a notes folder with three `.txt` files, **when** the developer runs `notes count`, **then** it prints 3 on one line
- [ ] AC2: **Given** a file of another type in the notes folder, **when** the developer runs `notes count`, **then** that file is not counted
- [ ] AC3: **Given** a note in a sub-folder, **when** the developer runs `notes count`, **then** that note is not counted

### Story 2: Print the count for each sub-folder

- **story_type:** user
- **size:** S

**As a** developer who keeps notes in a terminal, **I want** one count for each sub-folder, **so that** I can see where my notes are.

#### Acceptance Criteria

- [ ] AC1: **Given** two sub-folders that hold notes, **when** the developer asks for counts by sub-folder, **then** one line names each sub-folder and its count
- [ ] AC2: **Given** an empty sub-folder, **when** the developer asks for counts by sub-folder, **then** its count is 0
- [ ] AC3: **Given** a notes folder with no sub-folders, **when** the developer asks for counts by sub-folder, **then** zero sub-folder lines are printed

### Story 3: Sort the sub-folder counts by size

- **story_type:** user
- **size:** S

**As a** developer who keeps notes in a terminal, **I want** the fullest sub-folder first, **so that** I find it without reading every line.

#### Acceptance Criteria

- [ ] AC1: **Given** sub-folders with different counts, **when** the developer asks for counts by size, **then** the sub-folder with the highest count is first
- [ ] AC2: **Given** two sub-folders with equal counts, **when** the developer asks for counts by size, **then** they are ordered by name
- [ ] AC3: **Given** one sub-folder, **when** the developer asks for counts by size, **then** one line is printed

## Assumptions

## Out of Scope

## Open Questions
