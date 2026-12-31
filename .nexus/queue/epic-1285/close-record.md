---
title: "Close Record: Simplify planning behaviour in /nxs.epic"
epic: "#1285"
feature: "Epic Stage"
date: 2026-12-31
nexus_version: 2.1.0
analyze: ran 2026-12-31 @ f91de8fb9377a4394269ee284abb3906ce5ddd9a
record: "#1411"
record_hash: 871fda629141c0d46efa27c1eefd95a5848cf9f8a51db7567fece9d5ec872be2
range:
  - repo: sameera/nexus
    pr: 1415
    base: 2793be541be9ca0cfdf3a49db75593dffd68f9ff
    head: 91e48af0dc17e1d9b3ac8f5d63fd9d767c6471ee
story_ranges:
  - story: "#1322"
    ranges:
      - { repo: sameera/nexus, pr: 1415, base: 2793be541be9ca0cfdf3a49db75593dffd68f9ff, head: 91e48af0dc17e1d9b3ac8f5d63fd9d767c6471ee }
  - story: "#1323"
    ranges:
      - { repo: sameera/nexus, pr: 1415, base: 2793be541be9ca0cfdf3a49db75593dffd68f9ff, head: 91e48af0dc17e1d9b3ac8f5d63fd9d767c6471ee }
  - story: "#1324"
    ranges:
      - { repo: sameera/nexus, pr: 1415, base: 2793be541be9ca0cfdf3a49db75593dffd68f9ff, head: 91e48af0dc17e1d9b3ac8f5d63fd9d767c6471ee }
  - story: "#1325"
    ranges:
      - { repo: sameera/nexus, pr: 1415, base: 2793be541be9ca0cfdf3a49db75593dffd68f9ff, head: 91e48af0dc17e1d9b3ac8f5d63fd9d767c6471ee }
  - story: "#1326"
    ranges:
      - { repo: sameera/nexus, pr: 1415, base: 2793be541be9ca0cfdf3a49db75593dffd68f9ff, head: 91e48af0dc17e1d9b3ac8f5d63fd9d767c6471ee }
landed_check:
  - story: "#1322"
    result: unchanged
    prs:
      - { repo: sameera/nexus, pr: 1415, result: unchanged }
  - story: "#1323"
    result: unchanged
    prs:
      - { repo: sameera/nexus, pr: 1415, result: unchanged }
  - story: "#1324"
    result: unchanged
    prs:
      - { repo: sameera/nexus, pr: 1415, result: unchanged }
  - story: "#1325"
    result: unchanged
    prs:
      - { repo: sameera/nexus, pr: 1415, result: unchanged }
  - story: "#1326"
    result: unchanged
    prs:
      - { repo: sameera/nexus, pr: 1415, result: unchanged }
---

# Close Record: Simplify planning behaviour in /nxs.epic

## Key Decisions

- **D1 — One outline sizes the epic in every planning mode (#1411).** The right-size phase becomes the only sizing step. It runs for a typed intent, a promoted stub and a finished discovery. It writes the outline as its own file, rolls it up once and asks the right-size question at most once. The text of that question carries the outline. The size table, the factors weighed today and the options do not change. **Why:** The lead decides on the stories themselves, before any effort goes into a draft. The outline cannot live in the draft file, because a new session reads that file as an unfiled draft and would offer to resume it at the digest. A stub's estimate was made without sized stories, so it cannot stand in for the rollup. **Refuted alternative:** Keep the outline only in the conversation. It needs no file. It lost because a long run whose conversation was summarized could not compare the draft with the outline.
- **D2 — A draft that grows is reported at the digest, not asked about again (#1411).** When the drafted stories differ from the outline in number, size or dependencies, the complexity is derived again from them. The stage compares the two each time the digest is about to be shown, so a resumed draft is compared too. If the size is higher, the digest gives both values and what raised it. The notice is not written into the epic. A banner that stands because the lead went on past the right-size question states the drafted size, and it is removed when that size is M or smaller. **Why:** The lead can still revise at the digest, so a second question adds a stop and no new choice. `--resume` goes straight to the digest, so a comparison made only while drafting would be lost after a `revise`. A banner that kept the outline's size would state a size the filed stories do not have. **Refuted alternative:** Write the ordinary size banner into the epic when the draft grew above M and the question was never asked. Later readers would then see the warning. It lost because that banner says the lead chose to go past the right-size question, and here no such choice was made.
- **D3 — The sharpness check states the one mode it runs in (#1411).** The check runs for a typed intent only, before the outline. The stage states that rule for the check itself. **Why:** The right-size phase now runs in every planning mode, so there is no skip rule left to inherit. Both exemptions still hold. A promoted stub was already discovered, and a discovery is what the check refers people to. **Refuted alternative:** none
- **D4 — No smallest number of stories, and a warning above eight wherever the lead decides (#1411).** The stage writes the smallest set of independently deliverable stories. Above eight, the count warning appears with the right-size question, counted on the outline. It appears again at the digest, counted on every drafted story, ticked or not. It is also in the text of each question. **Why:** The digest needs its own warning, because an epic of M or smaller and a resumed draft never meet the right-size question. Text shown before a question is not always on screen when the lead answers. **Refuted alternative:** Warn only the first time the lead decides. It is quieter. It lost because the drafted set can differ from the outline the lead saw.
- **D5 — The epic gate alone classes an open question, and the lead settles it once (#1411).** The epic gate reports an unresolved clarification as decision-required, outside the four severities and outside the total of findings. The stage has one rule for the report: critical and high findings stop the digest, and decision-required items go to the open-questions gate. That gate asks about each question once in a session, whichever report names it. **Why:** The epic gate runs again after an approval that changed the story set. It then reports a question the lead already chose to proceed with. Asking again would add a stop after the approval. **Refuted alternative:** Report the clarification as a medium finding. It needs no new class and would not block. It lost because medium says nothing about who must act, so the stage would still need a rule of its own.
- **D6 — Two choices, and the numbers are typed after approve (#1411).** The digest offers `approve` and `revise`. The description of `approve` and the line under the checklist show the form `approve 2,4`. What follows `approve` goes to the filing command unchanged, and the command decides what is a line number. Choosing the option passes no text on. Once a selection was applied to the draft, the gate shows no typed form, and the stage refuses numbers and passes none on, as today. #1325:AC1 is therefore read as the first digest, before any selection was applied. The Codex preamble is shared by every generated skill, so its example becomes `approve 2,4` and names the approval digest of the epic stage. The checkpoint of `/nxs.decision-record` keeps its input as it is. **Why:** A choice cannot carry numbers, so a third choice always needs a second answer. The command already refuses other words and names them. The question tool can add a recommended mark to a label, and that mark must not reach the command. Today a missing third choice stops a second selection. With the numbers typed after `approve`, the stage needs a rule for it. The command reads the same number typed again as a repeat of the first selection, so the run could file without the flip the lead named. **Refuted alternative:** Also accept the old wording and connecting words such as "and". It is kinder to habit. It lost because the stage would then interpret text at a gate that files issues, and #1325:AC3 asks for a refusal.
- **D7 — Each removed instruction leaves a check, and each valid reason moves to the design document (#1411).** The story that removes one of the four old instructions adds a check to the ordinary test run that it is gone. A test that pinned old wording is replaced by one that pins the new behaviour at the same stop. The two still-valid reasons move to the design document in their original words. The razor is not edited. Its shared gate shape asks for a plain approval, an approval that names a selection, and `revise`. `approve` and `approve <numbers>` are those two approvals, and the stage says that they share one option. The shape also already allows a typed list and an empty selection. **Why:** Three target tasks passed before any change, so the comparison needs other evidence for those behaviours. The conformance check of #1310 found that a removed sentence had lost its reason. **Refuted alternative:** none
- **D8 — One branch in number order, one minor release, one full run with at most one repeat (#1411).** The stories are built in number order on one branch. The first raises the version to the next minor and opens one changelog entry, which the others extend. The four stories are reviewed before the full run. Both suites then run once on one commit, from a separate clean checkout, and the comparison is kept as a comment on #1326. If a trial fails and the stage is then fixed, both suites run once more on the fixed commit. Any further full run needs the lead's word. Another later change to a file that ships gets single trials of the tasks it touches. **Why:** The stories edit overlapping text in one file. The release rule makes a stage that decides differently a minor release. A refused old answer files nothing and shows the new form, so no working pipeline breaks. #1310 handled late wording changes with single trials. The lead set the limit of one repeat, because a full run is 45 stage runs on their subscription. **Refuted alternative:** A major version, because `approve with changes` is no longer accepted. It would warn louder. It lost because the lead recovers with one more answer.
- **D9 — Planning text that went stale is corrected (#1411).** Five sentences written on 2026-12-20 are corrected to what is true now. None changes the scope or a criterion. **Why:** #1286 was closed as not planned, and #1328 owns the split of the stage. Three target tasks pass on today's stage. Two test files pin the old option label. **Refuted alternative:** none
- **Story count warning stated once and referred to from both gates** (a decision stub the verdict on sameera/nexus#1415 confirmed). **Why:** Two copies of the wording could drift apart. **Refuted alternative:** Write the warning into each gate template.
- **outline.md ends with its own complexity line, and a rollup above M there records that the lead went past the right-size question** (a decision stub the verdict on sameera/nexus#1415 confirmed). **Why:** A resumed draft must compare sizes and derive the banner without the earlier conversation. **Refuted alternative:** Read the choice from the banner in the draft.
- **The growth comparison sits in Phase 5 and the rollup rule in Phase 2** (a decision stub the verdict on sameera/nexus#1415 confirmed). **Why:** The comparison runs each time the digest is shown, also on a resumed draft that skips Phases 2 to 4. **Refuted alternative:** Compare at the end of Phase 3.
- **The decision-required count sits at the end of the severity line** (a decision stub the verdict on sameera/nexus#1415 confirmed). **Why:** The record names both places, and the eval grader reads the critical and high counts unchanged. **Refuted alternative:** A separate report line for the count.
- **The typed answer is passed to --select as one argument with no shell expansion** (a decision stub the verdict on sameera/nexus#1415 confirmed). **Why:** The text now reaches the command unfiltered, so a quote or $ in it must not change the command line. **Refuted alternative:** Have the stage filter the text first.
- **The answer table and the revise bullet both send revise to the Phase 7 report** (a decision stub the verdict on sameera/nexus#1415 confirmed). **Why:** The table row said only "Stop.", and most runs then ended without the report. **Refuted alternative:** Change the table row alone.

## Deviation Rationale

none

## Named-Test Results

- G1 — named test passed at the head
- G2 — named test passed at the head
- G3 — named test passed at the head
- G4 — named test passed at the head
- G5 — named test passed at the head
- G6 — named test passed at the head
- G7 — named test passed at the head
- G8 — named test passed at the head
- G9 — named test passed at the head
- G10 — named test passed at the head
- G11 — named test passed at the head
- G12 — named test passed at the head
- G13 — named test passed at the head
- G14 — named test passed at the head
- G15 — named test passed at the head
- G16 — named test passed at the head
- G17 — named test passed at the head
- G18 — named test passed at the head
- G19 — named test passed at the head
- G20 — named test passed at the head
- G21 — named test passed at the head
- G22 — named test passed at the head
- G23 — named test passed at the head
- G24 — named test passed at the head
- G25 — named test passed at the head
- G26 — named test passed at the head
- G27 — named test passed at the head
- G28 — named test passed at the head
- G39 — named test passed at the head
- G29 — named test passed at the head
- G30 — named test passed at the head
- G31 — named test passed at the head
- G32 — named test passed at the head
- G33 — named test passed at the head
- G34 — named test passed at the head
- G35 — named test passed at the head
- G36 — named test passed at the head
- G40 — named test passed at the head
- G37 — named test passed at the head
- G38 — named test passed at the head

## Waived Stories

none

## Deferred Scope

none
