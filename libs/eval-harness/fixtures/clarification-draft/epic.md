---
epic: "Count the notes in the notes folder"
slug: count-notes
created: 2026-12-20
type: enhancement
complexity: S
complexity_drivers: [one new read-only command]
concepts: []
link:
---

# Epic: Count the notes in the notes folder

## Description

A developer can ask Acme Notes how many notes the notes folder holds, without listing the folder and counting by hand.

## Success Metrics

- The command prints the number of note files as one integer on one line.

## Personas

Per `docs/product/context.md`.

## Implementation Order

- **Print the note count** — blocked by: none
- **Print the count for each sub-folder** — blocked by: Print the note count

## Smallest Usable Version

Print the note count

## User Stories

### Story 1: Print the note count [asked: "Add a `notes count` command"]

- **story_type:** user
- **size:** S

**As a** developer who keeps notes in a terminal, **I want** to print how many notes I have, **so that** I know the size of my notes folder.

#### Acceptance Criteria

- [ ] **Given** a notes folder with three `.txt` files, **when** the developer runs `notes count`, **then** it prints 3 on one line [asked: "prints the number of note files"]
- [ ] **Given** a file of another type in the notes folder, **when** the developer runs `notes count`, **then** that file is not counted [asked: "counts files with the `.txt` extension"]

### Story 2: Print the count for each sub-folder [inferred]

- **story_type:** user
- **size:** S

**As a** developer who keeps notes in a terminal, **I want** one count for each sub-folder, **so that** I can see where my notes are.

#### Acceptance Criteria

- [ ] **Given** two sub-folders that hold notes, **when** the developer asks for counts by sub-folder, **then** one line names each sub-folder and its count [inferred]
- [ ] **Given** an empty sub-folder, **when** the developer asks for counts by sub-folder, **then** its count is 0 [inferred]

## Assumptions

## Out of Scope

## Open Questions

- [NEEDS CLARIFICATION: Are notes whose file name starts with a dot counted?]
