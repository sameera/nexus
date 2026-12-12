---
title: "Close Record: Tell the user when a newer Nexus release is published"
epic: "#1162"
feature: "Component Distribution"
date: 2026-12-12
nexus_version: 1.31.1
analyze: ran 2026-12-12 @ 63670c30bec289e3c8e109f5405adc9ddadb208b
record: "#1166"
record_hash: dacf24c57f460857b5913fb926f69fc98ef416cdf17899855db26924158a5141
range:
  - repo: sameera/nexus
    pr: 1165
    base: 110976c7027890302a3efd58fafcb89967f8f9b2
    head: 2dd9cf22e2069ce44518985dcc5779bf39fd7607
  - repo: sameera/nexus
    pr: 1167
    base: 2dd9cf22e2069ce44518985dcc5779bf39fd7607
    head: ce9165d7b0c1bcae516570b1ce0545c8f7ce52e2
story_ranges:
  - story: "#1163"
    ranges:
      - { repo: sameera/nexus, pr: 1165, base: 110976c7027890302a3efd58fafcb89967f8f9b2, head: 2dd9cf22e2069ce44518985dcc5779bf39fd7607 }
      - { repo: sameera/nexus, pr: 1167, base: 2dd9cf22e2069ce44518985dcc5779bf39fd7607, head: ce9165d7b0c1bcae516570b1ce0545c8f7ce52e2 }
  - story: "#1164"
    ranges:
      - { repo: sameera/nexus, pr: 1165, base: 110976c7027890302a3efd58fafcb89967f8f9b2, head: 2dd9cf22e2069ce44518985dcc5779bf39fd7607 }
landed_check:
  - story: "#1163"
    result: unchanged
    prs:
      - { repo: sameera/nexus, pr: 1165, result: unchanged }
      - { repo: sameera/nexus, pr: 1167, result: unchanged }
  - story: "#1164"
    result: unchanged
    prs:
      - { repo: sameera/nexus, pr: 1165, result: unchanged }
---

# Close Record: Tell the user when a newer Nexus release is published

## Key Decisions

- **D1 — Check in a separate background process (#1166).** A command starts a background check as a separate process and keeps the saved result per user. **Why:** The result can be saved after the command exits, without adding another executable to the release. This reason was recorded during the build. **Refuted alternative:** An unawaited request inside the command's own process. It is simpler and starts no extra process, but the command's exit can end the request before the result is saved.
- **D2 — Show only what an earlier check found (#1166).** A command prints the notice from the result saved before it started. **Why:** #1164 does not allow a command to wait for the check. **Refuted alternative:** Wait briefly for the registry when no recent result exists. It would let the first command show the notice, but it slows commands on a slow or missing connection, which #1164 exists to prevent.
- **D3 — Ask the npm registry and remove the older check (#1166).** The npm registry is the only source for the latest release. The older check in `nexus version`, which asked GitHub and waited for the answer, is removed. **Why:** The epic names the published registry as the source. The reason for removing the older check was confirmed for this record, not recorded during the build: two sources could disagree, and the older check made `nexus version` wait. **Refuted alternative:** none
- **D4 — Print the notice on standard error on every command (#1166).** Every command prints the notice on standard error for as long as the installed release is behind. **Why:** #1163 asks for the notice on any command and outside the output a script reads. The reason for repeating it was confirmed for this record, not recorded during the build: #1163 says any command, and repeating needs no extra state. **Refuted alternative:** none
- **D5 — Check every 12 hours (#1166).** A successful check is good for 12 hours. The attempt is claimed before the registry is asked, so commands run together make one request. **Why:** A once-a-day check can run just before a release is published, and the next one is then a day away. The notice would come later still. Twelve hours leaves half a day for the user to run the commands that start the check and show the notice. The lead chose this when the record was written. The merged build checks once a day. **Refuted alternative:** Check once a day, as built. It asks the registry half as often and matches #1163 as first written, but it misses the epic's one-day success metric.
- **D6 — Try a failed check again after an hour (#1166).** After a failed check, the next check is due in one hour. The last good answer is kept. **Why:** One moment offline should not cost the user the one-day promise. An hour also stops an offline machine from starting a check on every command. The lead chose this when the record was written. The merged build waits a day after a failure. **Refuted alternative:** Count a failed check like a successful one. It is one rule instead of two, but two failures in a row can miss the one-day success metric.
- **D7 — Name both update steps in the notice (#1166).** The notice tells the user to update the package and then run `nexus install`. **Why:** Updating the package alone leaves the old pipeline stages in place. Missing fixes to those stages is the problem the epic describes. Telling the user the step does not update the components for them, so it stays inside the epic's scope. The merged build names only the package step. **Refuted alternative:** none
- **D8 — Stay silent when the answer is not sure (#1166).** There is no notice and no error when a check fails or the saved result cannot be read. A version that is not a plain three-part release number is never compared, and an installed one starts no check. **Why:** #1164 asks for silence on failure. The reason for skipping pre-release versions was confirmed for this record, not recorded during the build: people on them are developing or testing Nexus, and their order against releases is ambiguous. **Refuted alternative:** none
- **Read the last result from a per-user cache and refresh it in a detached invocation of the existing executable.** (a decision stub the verdict on sameera/nexus#1165 confirmed). **Why:** The registry result can be saved after the command exits without adding another executable to the release. **Refuted alternative:** Run an unawaited fetch in the command process, where command exit can terminate the lookup.

## Deviation Rationale

- **Departs from record #1166 G1 — sameera/nexus#1165 DV1.** The notice is decided from the result saved before the command started. The command that starts a check therefore prints no notice, even when a newer release is already published. This is D2 working as approved, and it is also why #1163 AC1 is only partly met. **Why:** this follows from D2, approved in #1166. A command reports only what an earlier check found, because making it wait would break G6. #1167 does not change this. **Accepted by:** @sameera (https://github.com/sameera/nexus/pull/1165#issuecomment-7652592955)
- **Departs from record #1166 G2 — sameera/nexus#1165 DV2.** With one check per 24 hours, and the same 24-hour wait after a failed check, a release published just after a check can go unannounced for more than a day. **Why:** resolved in the merged follow-up #1167, through the 12-hour interval and the one-hour retry. **Accepted by:** @sameera (https://github.com/sameera/nexus/pull/1165#issuecomment-7652592955)
- **Departs from record #1166 G4 — sameera/nexus#1165 DV3.** The notice names only `npm install -g @sameeraperera/nexus@latest`. It does not tell the user to run `nexus install` afterwards. **Why:** resolved in the merged follow-up #1167. The notice names the package update and then `nexus install`. **Accepted by:** @sameera (https://github.com/sameera/nexus/pull/1165#issuecomment-7652592955)
- **Departs from record #1166 G11 — sameera/nexus#1165 DV4.** A successful check is treated as fresh for 24 hours, so the first command run after 12 hours does not start a new check. README.md and CHANGELOG.md also say at most once a day. **Why:** resolved in the merged follow-up #1167. A successful check is good for 12 hours. **Accepted by:** @sameera (https://github.com/sameera/nexus/pull/1165#issuecomment-7652592955)
- **Departs from record #1166 G12 — sameera/nexus#1165 DV5.** The attempt time is saved before the registry is asked, and the saved result does not record whether the attempt succeeded. A failed check therefore waits 24 hours like a successful one. **Why:** resolved in the merged follow-up #1167. A failed check is due again after one hour. **Accepted by:** @sameera (https://github.com/sameera/nexus/pull/1165#issuecomment-7652592955)
- **Departs from record #1166 G1 — sameera/nexus#1167 DV1.** The notice is decided from the result saved before the command started, so the command that starts a check prints no notice even when a newer release is already published. This is D2 working as approved, it is unchanged by this pull request, and it is why #1163 AC1 is only partly met. **Why:** this follows from D2, approved in #1166. A command reports only what an earlier check found, because making it wait would break G6. Same departure as accepted on #1165. **Accepted by:** @sameera (https://github.com/sameera/nexus/pull/1167#issuecomment-7653130181)

## Guarantee Evidence

- G1 — judged
- G2 — judged
- G3 — judged
- G4 — judged
- G5 — judged
- G6 — judged
- G7 — judged
- G8 — judged
- G9 — judged
- G10 — judged
- G11 — judged
- G12 — judged
- G13 — judged
- G14 — judged

## Waived Stories

none

## Deferred Scope

none
