---
feature: "Component Distribution"
feature_path: docs/features/component-distribution
epic: "Tell the user when a newer Nexus release is published"
slug: update-notice
created: 2026-12-12
type: enhancement
complexity: M
complexity_drivers: [single executable, one external registry read, no schema change]
concepts: []
link: "#1162"
record: "#1166"
record_state: closed
---

# Epic: Tell the user when a newer Nexus release is published

## Description

Nexus is installed from a published release, and adopters only learn about a new version when they go looking. An adopter can run an old release for months and miss fixes to the stages they depend on.

This epic makes the `nexus` executable check the published registry for the latest release in the background, and tell the user when a newer version than the installed one exists. The check must never slow a command down or make it fail.

## Success Metrics

- A user running an outdated release sees an update notice within one day of a newer release being published.
- No command takes measurably longer or exits differently because of the check, online or offline.

## Personas

Per `docs/product/context.md`.

## Smallest Usable Version

See an update notice when a newer release exists; Commands never wait on or fail because of the version check

## User Stories

### Story #1163: See an update notice when a newer release exists

- **story_type:** user
- **size:** M

**As a** Nexus user, **I want** to be told when a newer release than mine is published, **so that** I update before I miss fixes.

#### Acceptance Criteria

- [ ] **Given** a newer release than the installed one is published, **when** the user runs any `nexus` command, **then** the command prints a notice naming the installed version, the latest version, and the command to update.
- [ ] **Given** the installed release is the latest, **when** the user runs a command, **then** no notice is printed.
- [ ] **Given** a notice is shown, **when** the command's normal output is read by a script, **then** the notice does not appear in that output.
- [ ] **Given** the latest version was successfully checked less than 12 hours ago, **when** the user runs a command, **then** the registry is not queried again.

### Story #1164: Commands never wait on or fail because of the version check

- **story_type:** system
- **size:** S

**As a** Nexus user, **I want** the version check to happen in the background, **so that** my commands run as fast as they do today.

#### Acceptance Criteria

- [ ] **Given** the registry is unreachable or slow, **when** the user runs a command, **then** the command finishes in the same time and with the same exit code as with the check disabled.
- [ ] **Given** the check fails for any reason, **when** the command finishes, **then** no error from the check is printed.
- [ ] **Given** a check started by one command, **when** that command exits, **then** the result is still available to the next command.

## Assumptions

- The installed release is published under one package name on the public registry.
- Checking every 12 hours, and retrying a failed check after one hour, is often enough.

## Out of Scope

- Updating Nexus automatically.
- Updating the installed components in a repository.

## Open Questions

## Implementation Sequence

| Issue | blocked_by |
|---|---|
| #1163 | none |
| #1164 | #1163 |
