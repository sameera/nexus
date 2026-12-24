# Epic: nexus implement builds an epic that needs no decision record

## Description

A decision record is optional for a small epic. `/nxs.epic` does not mark an S epic as needing design, and `nexus implement` already accepts such an epic. The instructions it then gives its agents were written for an epic that has an approved record. A story session reads that the epic has no decision record, and then that the record is binding. It is also told to name tests after guarantees that do not exist. A fix session is told to read the record's decisions and guarantees. An agent may invent guarantee IDs or stop as blocked.

This epic gives a run with no record its own instructions. The acceptance criteria bind. The agent logs each non-obvious choice, and it leaves a choice that is costly to reverse to the lead. A story session stops as blocked on such a choice, and a fix session hands the item over as an escalation.

## Success Metrics

- In a run with no record and no `--retroactive`, no story or fix session is told to follow a decision record, or a decision or guarantee from one.
- The instructions given in a run with an approved record, and in a `--retroactive` run, are the same before and after this epic.

## Personas

Per `docs/product/context.md`.

## Smallest Usable Version

Story sessions build to the acceptance criteria when the epic has no record; Fix sessions work from the acceptance criteria when the epic has no record

## Assumptions

- `/nxs.analyze` already judges an epic that has no record and no needs-design label, so this epic changes nothing in it.
- Epic #1143 moves the same instructions into a skill and is not built yet. Whichever epic is built second keeps the no-record instructions this epic defines.

## Out of Scope

- Writing and approving a decision record by default for a small epic. `--retroactive` stays the way to ask for one.
- Changing which epics get the needs-design label.

## Open Questions

<!-- nexus:epic-meta
feature: "Unattended Epic Implementation"
feature_path: docs/features/unattended-implementation
feature_issue: "#1225"
epic: "nexus implement builds an epic that needs no decision record"
slug: implement-without-record
created: 2026-12-13
type: enhancement
complexity: S
complexity_drivers: [two small stories in one command, existing run modes must stay unchanged]
concepts: ["unattended-epic-implementation", "decision-record", "design-warrant", "scratch-capture", "nexus-pipeline", "publishing-config-resolution", "hld-build-input"]
link:
-->
