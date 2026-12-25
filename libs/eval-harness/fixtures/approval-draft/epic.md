---
epic: "Tag a note"
slug: tag-notes
created: 2026-12-20
type: enhancement
complexity: S
complexity_drivers: [one new command that edits a note file]
concepts: []
link:
---

# Epic: Tag a note

## Description

A developer can mark a note with a one-word tag, and the tag stays with the note.

## Success Metrics

- A tag added to a note is present in the note file after the command ends.

## Personas

Per `docs/product/context.md`.

## Implementation Order

- **Add a tag to a note** — blocked by: none
- **List the notes that carry a tag** — blocked by: Add a tag to a note
- **Remove a tag from a note** — blocked by: Add a tag to a note

## Smallest Usable Version

Add a tag to a note

## User Stories

### Story 1: Add a tag to a note [asked: "adds a one-word tag to a note"]

- **story_type:** user
- **size:** S

**As a** developer who keeps notes in a terminal, **I want** to tag a note, **so that** I can tell what it is about.

#### Acceptance Criteria

- [ ] **Given** a note with no tag, **when** the developer tags it `work`, **then** the note file holds the tag `work` [asked: "Tags are kept in the note file itself"]
- [ ] **Given** a tag of two words, **when** the developer adds it, **then** the command exits with an error and the note file is unchanged [asked: "adds a one-word tag"]

### Story 2: List the notes that carry a tag [inferred]

- **story_type:** user
- **size:** S

**As a** developer who keeps notes in a terminal, **I want** to list the notes with one tag, **so that** I find them again.

#### Acceptance Criteria

- [ ] **Given** two notes tagged `work` and one untagged note, **when** the developer lists the tag `work`, **then** exactly the two tagged notes are printed [inferred]
- [ ] **Given** a tag no note carries, **when** the developer lists it, **then** zero lines are printed [inferred]

### Story 3: Remove a tag from a note [inferred]

- **story_type:** user
- **size:** S

**As a** developer who keeps notes in a terminal, **I want** to remove a tag, **so that** a wrong tag does not stay.

#### Acceptance Criteria

- [ ] **Given** a note tagged `work`, **when** the developer removes `work`, **then** the note file no longer holds the tag [inferred]
- [ ] **Given** a note without the tag, **when** the developer removes it, **then** the note file is unchanged [inferred]

## Assumptions

- A note is a `.txt` file in the notes folder. [inferred]
- Tag names are matched without regard to letter case. [inferred]

## Out of Scope

- Sharing tags between machines. [inferred]

## Open Questions
