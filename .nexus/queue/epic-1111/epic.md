---
feature: "Pre-Epic Discovery"
feature_path: docs/features/pre-epic-discovery
epic: "The lead sees a discovery as one graph and picks the next decision"
slug: discovery-graph
created: 2026-12-03
type: enhancement
complexity: L
complexity_drivers: [new command that lays out a directed graph, four resume phases of /nxs.discover change, early-end ruling cascades across tickets, promotion must skip ruled-out tickets, three docs files change together]
concepts: ["pre-epic-discovery", "initiative", "release-changelog", "nexus-pipeline", "committed-queue", "distiller", "pr-driven-flow"]
link: "#1111"
record: "#1119"
record_state: closed
---

# Epic: The lead sees a discovery as one graph and picks the next decision

> ⚠️ **Utilization risk:** assessed L (1–2 weeks). Fills the sprint with no slack for overruns. Watch for scope creep.

## Description

A discovery run through `/nxs.discover` feels like an interrogation with no visible end. The lead cannot see which tickets are resolved, which are open and how they relate. The session picks the next ticket itself, so it can follow one line of decisions several levels deep while other lines stay untouched. Nothing after the start shows how far the open tickets have drifted from what the lead asked for.

This epic adds the discovery graph: one drawing of the whole discovery that a plain command builds from the discovery store. The drawing shows each ticket's number, title and state, how decisions lead to one another, and where unresolved fog sits. The stage redraws it after every change without asking. At each resume, the lead picks the next ticket by the number on the drawing, and can rule a ticket beyond the destination to end a line early.

The session adds no reading load. The drawing is a file the lead opens when they want it, and it is never decision content.

## Success Metrics

- A lead can open one file at any point in a discovery and see every ticket in it, each exactly once, with its number and its state.
- At every resume with more than one claimable ticket, the lead chooses the ticket the session works.
- A lead can end a line of decisions in one session, without resolving the tickets behind it one by one.
- No session prints a status readout or asks whether to redraw.

## Personas

Per `docs/product/context.md`.

## Smallest Usable Version

Draw a discovery as one graph; Show each ticket's state on the graph; Keep the graph current after every change; The lead picks the next ticket at resume

## User Stories

### Story #1112: Draw a discovery as one graph

- **story_type:** user
- **size:** M

**As a** lead running a discovery, **I want** one command that draws the whole discovery as a graph file, **so that** I can see how its decisions relate without reading every ticket.

#### Acceptance Criteria

- [ ] **Given** a discovery folder, **when** the lead runs `nexus discover graph <folder>`, **then** one drawing is written at a path that stays the same between runs and the command prints that path and nothing else
- [ ] **Given** any discovery, **when** it is drawn, **then** the destination appears once at the far left and every ticket appears exactly once with its two-digit number and its title
- [ ] **Given** a ticket that waits on two other tickets, **when** it is drawn, **then** it shows an incoming edge from each of them and sits to the right of the deepest one
- [ ] **Given** a discovery started before this change, **when** it is drawn, **then** the drawing succeeds and shows the blocking edges only
- [ ] **Given** a missing folder or a ticket that cannot be read, **when** the command runs, **then** it exits with a diagnostic and leaves no partial drawing behind

#### Notes

The command runs no model. The drawing is never committed. Existing tickets keep their place when new ones appear, so the drawing does not reshuffle between sessions.

### Story #1113: Show each ticket's state on the graph

- **story_type:** user
- **size:** S

**As a** lead, **I want** each ticket's state visible on the graph, **so that** I can tell explored regions from untouched ones and spot drift.

#### Acceptance Criteria

- [ ] **Given** resolved, open-claimable, open-blocked and claimed tickets, **when** the discovery is drawn, **then** each state looks different from the others and a claimed ticket shows its owner's login
- [ ] **Given** a viewer who cannot tell colours apart, **when** they read the drawing, **then** every state is still distinguishable by shape, outline or dash style
- [ ] **Given** a question labelled as inferred, **when** its ticket is drawn, **then** the ticket carries a distinct mark
- [ ] **Given** a discovery with at least one resolution, **when** it is drawn, **then** the last resolved ticket carries a marker
- [ ] **Given** a light or a dark display, **when** the lead opens the drawing, **then** it is readable on both

### Story #1114: Show fog and out-of-scope entries on the graph

- **story_type:** user
- **size:** S

**As a** lead, **I want** the still-unspecified and out-of-scope entries on the drawing, **so that** I can see where fog remains and what was ruled out.

#### Acceptance Criteria

- [ ] **Given** a not-yet-specified entry that names a ticket it hangs off, **when** the discovery is drawn, **then** the entry appears as a dashed node attached to that ticket
- [ ] **Given** a not-yet-specified entry that names no ticket, **when** the discovery is drawn, **then** it attaches to the destination
- [ ] **Given** out-of-scope entries, **when** the discovery is drawn, **then** they are listed in a box outside the graph with no edges

### Story #1115: Record which resolution made each ticket statable

- **story_type:** user
- **size:** S

**As a** lead, **I want** each new ticket to record which resolutions made its question statable, **so that** the graph shows how decisions lead to one another.

#### Acceptance Criteria

- [ ] **Given** a discovery being started, **when** its first tickets are written, **then** each records that no resolution sharpened it
- [ ] **Given** a resolution that makes a new question statable, **when** the new ticket is written, **then** it names that ticket and any other resolution it also needed
- [ ] **Given** a ticket with both an origin and a blocker, **when** it is drawn, **then** the origin edge is solid and the blocking edge is dashed
- [ ] **Given** a new fog entry that hangs off a ticket, **when** the session records it, **then** the entry names that ticket

### Story #1116: Keep the graph current after every change

- **story_type:** user
- **size:** S

**As a** lead, **I want** the graph redrawn by the stage whenever the discovery changes, **so that** a refresh always shows the current state without my asking.

#### Acceptance Criteria

- [ ] **Given** a discovery has just been started and committed, **when** the start finishes, **then** the graph is drawn once and its path is reported
- [ ] **Given** a resume, **when** the session reaches the ticket choice, **then** the graph has been redrawn first, including tickets pulled from another clone
- [ ] **Given** a resume session that commits a resolution, **when** it finishes, **then** the graph is redrawn without opening the file and without a prompt
- [ ] **Given** any session, **when** it runs, **then** it prints no status readout of the discovery

### Story #1117: The lead picks the next ticket at resume

- **story_type:** user
- **size:** M

**As a** lead resuming a discovery, **I want** to choose the next ticket by its number on the graph, **so that** I steer which line of decisions gets worked.

#### Acceptance Criteria

- [ ] **Given** more than one claimable ticket, **when** a resume starts, **then** the lead is asked to pick one, each option labelled with the ticket's number and title as drawn
- [ ] **Given** exactly one claimable ticket, **when** a resume starts, **then** no question is asked and that ticket is worked
- [ ] **Given** a last resolved ticket, **when** the choice is shown, **then** the ticket that continues its line is listed first
- [ ] **Given** more than four claimable tickets, **when** the choice is shown, **then** it offers the continuing ticket and the three in the least-explored regions, and any other ticket can be named by number
- [ ] **Given** the lead names a blocked or freshly claimed ticket, **when** the choice is applied, **then** it is refused with the reason

### Story #1118: The lead ends a line of decisions early

- **story_type:** user
- **size:** M

**As a** lead, **I want** to rule a ticket beyond the destination, **so that** a line with enough coverage stops producing questions.

#### Acceptance Criteria

- [ ] **Given** the chosen ticket at the resume choice, **when** the lead rules it beyond the destination with a reason, **then** that ruling is recorded as the ticket's resolution and is the session's one decision
- [ ] **Given** exactly one claimable ticket, **when** the lead names it with a reason to rule it beyond the destination in the resume arguments, **then** that ruling is recorded as the ticket's resolution and is the session's one decision
- [ ] **Given** a fog entry reachable only through the ruled ticket, **when** the ruling is recorded, **then** the entry moves to out of scope
- [ ] **Given** open tickets reachable only through the ruled ticket, **when** the ruling is recorded, **then** they receive the same ruling in the same commit
- [ ] **Given** an open ticket that another open line still leads to, **when** the ruling is recorded, **then** that ticket is left open
- [ ] **Given** a finished discovery containing ruled tickets, **when** it is promoted to issues, **then** no ruled ticket's decision is carried onto a filed issue

## Assumptions

- The ticket gate does not count as a new reading load, because it replaces the automatic pick with one choice
- Out-of-scope rulings are recorded as ordinary resolutions; a third ticket status is chosen only if promotion cannot tell them apart

## Out of Scope

- A progress percentage or an estimate of remaining sessions
- Opening the drawing automatically
- Any change to the destination rule, the one-decision-per-session rule, or the rule that discovery writes nothing to GitHub
- Any change to the surface sketch drawn inside a ticket

## Open Questions

## Implementation Sequence

| Issue | blocked_by |
|---|---|
| #1112 | none |
| #1113 | #1112 |
| #1114 | #1112 |
| #1115 | #1112 |
| #1116 | #1112 |
| #1117 | #1112 |
| #1118 | #1117 |
