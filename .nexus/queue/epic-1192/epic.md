---
feature: "Landed Change Intake"
feature_path: docs/features/landed-change-intake
feature_issue: "#1215"
epic: "Landed Changes Appear on Their Feature"
slug: landed-changes-on-features
created: 2026-12-13
type: enhancement
complexity: M
complexity_drivers: ["two feature surfaces: docs pages and feature issues", "distill gains a write to GitHub feature issues"]
concepts: ["intake-lane", "distillation-pr", "feature-listing", "concept-store", "distiller", "provenance-reference", "fix-lane"]
link: "#1192"
record: "#1197"
record_state: closed
---

# Epic: Landed Changes Appear on Their Feature

## Description

A feature shows the epics planned under it. It does not show the changes that landed outside planning. `/nxs.fix` and `/nxs.intake` can record which feature a change belongs to, but only in a temporary entry. `/nxs.distill` moves the reasoning into concept pages, writes the feature name nowhere, and the entry is then deleted.

After this epic, distill records each drained fix or intake change on the feature it names. In a repository that keeps features in the docs tree, the feature page gains a line for the change. In a repository that records features as GitHub issues, the feature issue shows the change instead. A lead reading a feature then sees both its planned epics and the changes that landed without one.

## Success Metrics

- Every fix or intake entry that names an existing feature is visible on that feature after its distillation PR merges, or the distill report names it as not recorded.
- Repeating a distill run never records the same change on a feature twice.

## Personas

Per `docs/product/context.md`.

## Smallest Usable Version

Distill lists a landed change on its feature page; Distill shows a landed change on its feature issue

## User Stories

### Story #1193: Distill lists a landed change on its feature page

**As a** lead running the pipeline, **I want** distill to list each fix or intake change on the feature page it names, **so that** the page shows what landed outside planned epics.

## Acceptance Criteria

- [ ] **Given** features kept in the docs tree and a drained fix or intake entry that names an existing feature, **when** distill opens the distillation PR, **then** that PR adds one line to the feature page's `## Changes` section, with the change's title and a link to the reference the entry recorded, whether that is a pull request or an issue
- [ ] **Given** an entry that names no feature, **when** distill drains it, **then** no feature page changes and the drain completes as it does today
- [ ] **Given** an entry that names a feature with no page, **when** distill reaches its checkpoint, **then** the checkpoint names the entry and the unmatched feature, no page is created, and the drain can still complete
- [ ] **Given** a change already listed on the feature page, **when** distill drains its entry again, **then** the page gains no second line

## Notes

`/nxs.fix` also accepts a reference that is not a pull request.

### Story #1194: Distill shows a landed change on its feature issue

**As a** lead whose repository records features as GitHub issues, **I want** distill to show each fix or intake change on its feature issue, **so that** the feature issue shows what landed outside planned epics.

## Acceptance Criteria

- [ ] **Given** features recorded as GitHub issues and a drained fix or intake entry that names an existing feature, **when** the distill run completes, **then** a reader of the feature issue can see the change and follow a link to it
- [ ] **Given** features recorded as GitHub issues, **when** distill drains any entry, **then** it creates and changes no feature page
- [ ] **Given** a distill run that is declined or stopped at its checkpoint, **when** the run ends, **then** no feature issue has changed
- [ ] **Given** a change already shown on the feature issue, **when** distill runs again for it, **then** the issue does not show it twice
- [ ] **Given** the feature issue cannot be found or updated, **when** the distill run ends, **then** its report names the change and the feature so the lead can add it by hand, and the distillation PR is still opened

## Notes

A feature issue is normally closed. Showing a change on it does not reopen it.

### Story #1195: Intake settles which feature a change belongs to

**As a** lead recording a landed change, **I want** intake to settle the change's feature with me, **so that** distill has a feature to record the change on.

## Acceptance Criteria

- [ ] **Given** a pull request that identifies exactly one existing feature, **when** intake shows its approval gate, **then** the gate states that feature as a fact the lead can correct
- [ ] **Given** a pull request that identifies no single feature, **when** intake shows its approval gate, **then** the lead can name a feature or leave it empty
- [ ] **Given** a feature settled at the gate, **when** intake writes the entry, **then** the entry records that feature, and its feature issue when there is one

## Notes

`/nxs.fix` already does this. Intake records a feature only when the pull request happens to name one, and never asks.

### Story #1196: Intake follow-ups name their feature

**As a** lead triaging the backlog, **I want** each follow-up that intake files to name its feature, **so that** the epic planned from it starts under the right feature.

## Acceptance Criteria

- [ ] **Given** an intake with a settled feature and a kept follow-up, **when** the follow-up is filed, **then** its body names the feature the same way a stub filed by `/nxs.epic` does
- [ ] **Given** an intake with no feature, **when** a follow-up is filed, **then** its body carries no feature line
- [ ] **Given** a follow-up that names its feature, **when** the lead plans it with `/nxs.epic`, **then** planning uses that feature without asking for one

## Assumptions

- A change that has landed stays on its feature issue even if the distillation PR is later closed unmerged, because the change itself did land.

## Out of Scope

- Adding fixes and intake changes that were distilled before this ships to their features.
- Changing how `/nxs.epic` lists epics on a feature.
- Making a feature mandatory in `/nxs.fix` or `/nxs.intake`.

## Open Questions

## Implementation Sequence

| Issue | blocked_by |
|---|---|
| #1193 | none |
| #1194 | none |
| #1195 | none |
| #1196 | #1195 |
