---
title: "Close Record: nexus implement ends a run in a ready pull request without wasted rounds"
epic: "#1151"
feature: "Unattended Epic Implementation"
date: 2026-12-11
nexus_version: 1.30.0
analyze: ran 2026-12-11 @ 1427be3b4af38028f27e159e8b36c03c3da3e5e4
record: "#1158"
record_hash: d5990d5245a5e069b50c0e54da46cc96babfb3810de16f6b5aa5f0dc950bd076
range:
  - repo: sameera/nexus
    pr: 1160
    base: 5fe3d6455a5446b1c902cdcd519afeff49563e2d
    head: 959ee3cd5a2c762a320f7c9b8f850d3aa932dab4
story_ranges:
  - story: "#1152"
    ranges:
      - { repo: sameera/nexus, pr: 1160, base: 5fe3d6455a5446b1c902cdcd519afeff49563e2d, head: 959ee3cd5a2c762a320f7c9b8f850d3aa932dab4 }
  - story: "#1153"
    ranges:
      - { repo: sameera/nexus, pr: 1160, base: 5fe3d6455a5446b1c902cdcd519afeff49563e2d, head: 959ee3cd5a2c762a320f7c9b8f850d3aa932dab4 }
  - story: "#1154"
    ranges:
      - { repo: sameera/nexus, pr: 1160, base: 5fe3d6455a5446b1c902cdcd519afeff49563e2d, head: 959ee3cd5a2c762a320f7c9b8f850d3aa932dab4 }
  - story: "#1155"
    ranges:
      - { repo: sameera/nexus, pr: 1160, base: 5fe3d6455a5446b1c902cdcd519afeff49563e2d, head: 959ee3cd5a2c762a320f7c9b8f850d3aa932dab4 }
  - story: "#1156"
    ranges:
      - { repo: sameera/nexus, pr: 1160, base: 5fe3d6455a5446b1c902cdcd519afeff49563e2d, head: 959ee3cd5a2c762a320f7c9b8f850d3aa932dab4 }
  - story: "#1157"
    ranges:
      - { repo: sameera/nexus, pr: 1160, base: 5fe3d6455a5446b1c902cdcd519afeff49563e2d, head: 959ee3cd5a2c762a320f7c9b8f850d3aa932dab4 }
landed_check:
  - story: "#1152"
    result: unchanged
    prs:
      - { repo: sameera/nexus, pr: 1160, result: unchanged }
  - story: "#1153"
    result: unchanged
    prs:
      - { repo: sameera/nexus, pr: 1160, result: unchanged }
  - story: "#1154"
    result: unchanged
    prs:
      - { repo: sameera/nexus, pr: 1160, result: unchanged }
  - story: "#1155"
    result: unchanged
    prs:
      - { repo: sameera/nexus, pr: 1160, result: unchanged }
  - story: "#1156"
    result: unchanged
    prs:
      - { repo: sameera/nexus, pr: 1160, result: unchanged }
  - story: "#1157"
    result: unchanged
    prs:
      - { repo: sameera/nexus, pr: 1160, result: unchanged }
---

# Close Record: nexus implement ends a run in a ready pull request without wasted rounds

## Key Decisions

- **D1 — Use scoped analyze after the first verdict (#1158).** The command passes the scoped mode on every analyze round after a fix round. It also passes it on a re-run's first analyze round when a trusted verdict is already on the pull request. With no trusted verdict, the round is a full run. **Why:** On epic #263, run 3, verdict 2 was a full analyze. It drew 2 Critical and 5 High items, and four of the seven were in files the fix did not touch. The progress check passed anyway, because the set of open IDs had changed. The scoped mode already judges in full when the record was revised, the story set changed, or the earlier verdict cannot say what a change affects. So a scoped round loses no coverage in the case the #991 entry worried about. **Refuted alternative:** Keep the always-full analyze that #991 decided. It lost because the scoped mode already falls back to a full run when the record is revised.
- **D2 — End the loop at analyze's own gate (#1158).** The pull request is marked ready when the newest trusted verdict for the head has no open Critical or High item and a passing test-run result exists for that head. The loop no longer fixes Medium items, and they do not keep it running. They stay listed on the verdict. The fix round's work list is the open Critical and High items, and progress is a change in the set of open Critical and High IDs. **Why:** Analyze's own headline calls a pull request clear to merge on exactly that condition, so the loop stops where the gate stops. On run 3 the Medium item F1 drew a fix round on a verdict that was already clear to merge, and that round produced the escalation. **Refuted alternative:** Keep Medium items in the loop. It gives a cleaner pull request with no lead step. It lost because it spends rounds and risk on items the gate does not block.
- **D3 — Escalate a record conflict in the round that finds it (#1158).** A fix round reads every record decision and guarantee that governs the code it changes, not only the ones the item cites. If a fix needs the fixer to choose between designs, so that it would write a decision stub, the item is an escalation and no code changes for it. This replaces the "Read only what an item cites" instruction from epic #1099. **Why:** On run 3, item F1 was a conflict between two record decisions. The fixer followed analyze's suggested fix and never read the other decision. The result was departure DV4. **Refuted alternative:** Keep the citing-only reads and let analyze catch the departure next round. It is cheaper per round. It lost because a departure that only an answer or a record revision can close is then found one round late, after a wasted fix and a wasted analyze.
- **D4 — Fix the fixable items when one escalates (#1158).** A fix round that finds an escalation still fixes and commits every fixable item. The command then runs today's post-fix checks on those commits, pushes them, and stops with the escalations. A round with only escalations stops with no commit and no push. **Why:** On run 3, one escalation held back six fixable items. The lead then had to wait for another run to get fixes that needed no decision. **Refuted alternative:** Keep all-or-nothing rounds. The stop is simpler, and the lead never sees a half-fixed pull request at an escalation. It lost because the fixable work does not depend on the escalation and is otherwise redone on the next run.
- **D5 — Run the test command on the base commit in the preflight (#1158).** Before any agent runs, the command runs the fixed test command at the base commit. If it does not exit 0, the command refuses and shows the failing result. When a story check fails only through an untouched-file failure, the command keeps the commit on the local run branch, does not push it, and makes a re-check stop. Every other failure is rejected as today. Retrying a story that fails its check is epic #1126, and this decision does not define it. **Why:** On run 1 a flaky test failed on the untouched base. The story was fully built (57 turns), then rejected, and rebuilt on the next run. **Refuted alternative:** Run the test command only after each story, as today. It costs no extra suite run. It lost because a failure on untouched code is found only after a full story build, and that build is then thrown away.
- **D6 — Wait for the pushed head before the test run (#1158).** After every push, before the test run, the command polls the pull request head until it equals the pushed commit. If it never does within the head-wait timeout, the run stops with a reason that names the pushed commit, the head GitHub reported and the timeout. **Why:** On run 2 the test run compares the checkout with the head that `gh pr view` reports, and GitHub still reported the old head right after the push. **Refuted alternative:** Retry the test run when it refuses on a head mismatch. It needs no new step. It lost because a real mismatch, such as a wrong checkout, would hide behind the retries.
- **Pass --resolve whenever a trusted verdict with judgments is on the pull request, replacing the separate after-answers flag** (a decision stub the verdict on sameera/nexus#1160 confirmed). **Why:** Mechanism step 4 states one rule, and a verdict without judgments would make the scoped run stop with nothing to carry **Refuted alternative:** Pass --resolve only after a fix round and on a re-run, keeping the answers flag
- **The push after an escalation runs no head wait and no test run** (a decision stub the verdict on sameera/nexus#1160 confirmed). **Why:** D4 names only the post-fix checks and the push, and the head wait is tied to a test run that follows a push **Refuted alternative:** Run the test run on the pushed head before stopping
- **A report file and a changed path match by path suffix on a folder boundary** (a decision stub the verdict on sameera/nexus#1160 confirmed). **Why:** A runner in a subproject reports relative paths, and a loose match errs toward rejecting **Refuted alternative:** Exact path equality
- **The base test detaches at the base commit, refuses on a dirty tree, and always switches back** (a decision stub the verdict on sameera/nexus#1160 confirmed). **Why:** G14 needs a clean checkout on the run branch afterwards **Refuted alternative:** Run the suite on the run branch tip
- **Head wait of 180 seconds, polled every 5 seconds, right before each test run** (a decision stub the verdict on sameera/nexus#1160 confirmed). **Why:** The epic caps the timeout at a few minutes, and every test run follows a push **Refuted alternative:** Wait after every push, including story pushes no test run follows
- **A report file counts only when it is a source-file path** (a decision stub the verdict on sameera/nexus#1160 confirmed). **Why:** Dotted class names, describe titles and package paths never match a changed file, so they must reject **Refuted alternative:** Any name with a separator or a dotted suffix

## Deviation Rationale

none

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
- G15 — judged
- G16 — judged
- G17 — judged
- G18 — judged
- G19 — judged
- G20 — judged
- G21 — judged
- G22 — judged
- G23 — judged
- G24 — judged

## Waived Stories

none

## Deferred Scope

none
