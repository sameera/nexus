---
title: "Update Notice"
aliases: ["upgrade notice", "newer release notice", "version check", "update check", "background version check", "out-of-date install"]
touches: ["release-identity", "published-package", "environment-guard", "nexus-setup-cli", "verb-reachability"]
last_updated_by: "#1162"
status: active
verification: verified
---

# Update Notice

Every command tells the user when a newer Nexus release than the installed one is published. The command prints what an earlier background check saved and never waits for the registry. A failed check prints nothing and changes no exit code.

## How It Works

Each command reads the result of the last check, which is kept per user, outside any repository. If the saved release is newer than the installed one, the command prints the notice before its own work. The notice names both versions and both update steps: update the package, then run the install verb.

If the saved result is too old, the command also starts a separate background process and carries on. That process asks the public npm registry for the latest release. It can finish after the command has exited, so a later command shows what it found.

The background process records its attempt before it asks, marked as not yet successful. A process that dies midway therefore counts as a failure. A short lock protects that step, and a lock left by a dead process is cleared after a minute.

Only plain three-part release versions are compared. An installed pre-release starts no check and gets no notice. There is no setting that turns the check off.

## Key Invariants

1. A command reports only what an earlier check saved, so the command that starts a check never shows its answer.
2. No command waits for the registry, and the check never changes an exit code.
3. The notice goes to standard error, never to standard output.
4. A successful check is good for 12 hours; a failed one is due again after one hour.
5. Commands run together make one registry request between them.
6. A failed check prints no error and keeps the last version found.
7. The notice repeats on every command while the installed release is behind, and names both update steps.

## Integration Points

- [release-identity](release-identity.md) — supplies the installed version that is compared; when that version is absent, no check runs and no notice appears.
- [published-package](published-package.md) — the package whose latest registry release the check asks for, and the first of the two update steps.
- [environment-guard](environment-guard.md) — reports defects and ignores version differences; this notice is the separate place a version difference is reported.
- [nexus-setup-cli](nexus-setup-cli.md) — owns the install verb the notice names as the second step, because updating the package alone leaves old stages in place.
- [verb-reachability](verb-reachability.md) — the background check reruns the same executable without declaring a verb, because no component body invokes it.

## Decision Log

### 2026-12-12 — #1162 — Commands report a saved check instead of waiting for a fresh one

Adopters learned about a release only by looking, and could miss stage fixes for months. The check runs in a separate process because its result can then be saved after the command exits, with no second executable. Refuted: an unawaited request inside the command, which the command's exit can end before the result is saved. Refuted: a short wait when no recent result exists, which slows every command on a bad connection. The accepted cost is that the command that starts a check cannot show its answer, so the promise that any command prints the notice is not met for that one command.

The npm registry is the only source. An older check inside the version verb asked GitHub and waited for the answer. It was removed because two sources could disagree and it made that verb wait.

The first build checked once a day, and waited a day after a failure too. A follow-up in the same epic changed this to 12 hours and one hour. Refuted: keeping once a day, which halves the requests but can miss the goal of a notice within one day of a release. Refuted: treating a failure like a success, which is one rule instead of two but can miss the same goal after two failures. The follow-up also added the install step to the notice, because updating the package alone leaves the old stages in place.

The notice repeats on every command because that needs no extra saved state. A user who stays on an older release on purpose sees it every time. The check stays silent when its answer is not sure, so a check that always fails looks the same as being up to date. Pre-release versions are skipped because their order against releases is ambiguous.
