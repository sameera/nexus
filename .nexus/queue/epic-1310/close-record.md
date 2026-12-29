---
title: "Close Record: The /nxs.epic stage files through nexus epic-file, and finishes a partly filed run"
epic: "#1310"
feature: "Epic Stage"
date: 2026-12-29
nexus_version: 1.60.0
analyze: ran 2026-12-29 @ d839ce94d223fe61eedc7337635162e69aba4996
record: "#1399"
record_hash: 515cb4b4c3203addeeb0dce522ca33a3f9ed325833aa68e3e1a8e994d7683824
range:
  - repo: sameera/nexus
    pr: 1402
    base: ff5d94da36c279cd045995ab7e99c897b23884c4
    head: 5c62527c60b8e479df41bc238511589fbafff656
story_ranges:
  - story: "#1317"
    ranges:
      - { repo: sameera/nexus, pr: 1402, base: ff5d94da36c279cd045995ab7e99c897b23884c4, head: 5c62527c60b8e479df41bc238511589fbafff656 }
  - story: "#1318"
    ranges:
      - { repo: sameera/nexus, pr: 1402, base: ff5d94da36c279cd045995ab7e99c897b23884c4, head: 5c62527c60b8e479df41bc238511589fbafff656 }
  - story: "#1319"
    ranges:
      - { repo: sameera/nexus, pr: 1402, base: ff5d94da36c279cd045995ab7e99c897b23884c4, head: 5c62527c60b8e479df41bc238511589fbafff656 }
  - story: "#1320"
    ranges:
      - { repo: sameera/nexus, pr: 1402, base: ff5d94da36c279cd045995ab7e99c897b23884c4, head: 5c62527c60b8e479df41bc238511589fbafff656 }
  - story: "#1321"
    ranges:
      - { repo: sameera/nexus, pr: 1402, base: ff5d94da36c279cd045995ab7e99c897b23884c4, head: 5c62527c60b8e479df41bc238511589fbafff656 }
landed_check:
  - story: "#1317"
    result: unchanged
    prs:
      - { repo: sameera/nexus, pr: 1402, result: unchanged }
  - story: "#1318"
    result: unchanged
    prs:
      - { repo: sameera/nexus, pr: 1402, result: unchanged }
  - story: "#1319"
    result: unchanged
    prs:
      - { repo: sameera/nexus, pr: 1402, result: unchanged }
  - story: "#1320"
    result: unchanged
    prs:
      - { repo: sameera/nexus, pr: 1402, result: unchanged }
  - story: "#1321"
    result: unchanged
    prs:
      - { repo: sameera/nexus, pr: 1402, result: unchanged }
---

# Close Record: The /nxs.epic stage files through nexus epic-file, and finishes a partly filed run

## Key Decisions

- **D1 — Every approval makes a checking call and then one filing call (#1399).** The stage always makes the checking call first, whatever the lead approved. When the result names left-out stories, it derives the complexity, drivers and banner again and runs the epic gate. Then it makes one filing call, which creates every issue. **Why:** The command does not stop by itself when the story set changed and the complexity still fits. A plain approval also changes the set whenever a drafted story arrives unticked. The result's list of left-out stories answers whether the set changed, so the model does not work that out. The checking call also names missing values, and lets the stage compare the filed set before anything is irreversible. **Refuted alternative:** Use the stop only when the approval changes the story set. It saves one call on some runs. It lost because the model would have to decide from the checklist whether the set changed, and a wrong answer files without the gate's report.
- **D2 — The stage hands over the draft as the reviewer read it (#1399).** The stage passes the typed numbers unchanged on the checking call and deletes nothing from the draft. The filing call names no numbers. The stage makes a call without numbers only after a result has said that the selection is applied, or when the lead typed none. **Why:** The command can only defer a story it can see was left out. If the stage deletes stories first, no deferral stub is filed. A call without numbers on a fresh draft files the ticked set, so forgetting the numbers would file the wrong set. **Refuted alternative:** Repeat the same numbers on the filing call. The call would then say in full what it files. It lost because the command refuses them when the gate's finding led to an edit of a checklist line.
- **D3 — A refused selection returns to the same checklist, and an applied one is never followed by new numbers (#1399).** On a refusal nothing was applied, so the draft and its numbering are unchanged. The stage shows the refused numbers and the reason, names both stories of an open set, and asks for the approval again. The lead then types a whole new selection. Once a selection was applied, the stage takes no numbers for that draft again, also in a resumed session. It then offers only `approve` and `revise`. If the epic gate needs a change to a line the lead approved, the stage returns to that shorter choice. **Why:** After the edit, the same number names another line. The command reads the same number as a repeat and files the first set. That is R2 of the record of #1309. **Refuted alternative:** Put back the draft copy the command kept, and show the full checklist again, as the record of #1309 suggests. The lead could then choose again by number. It lost because a plain approval on the restored draft applies the earlier numbers again, and because it discards edits the lead made by hand.
- **D4 — Phase 6 keeps judgment only (#1399).** These stay in the stage: the labels of each story, chosen from the declared ones; the feature's one line; the stub's line and estimate; the complexity, its drivers and any banner; the second epic gate; the decisions text; acting on refusals; and the wording of the report. Every deterministic step of the inventory leaves, both from Phase 6 and from "Applying the approved set". The steps that file a feature issue and read it back stay only for the oversized path. References elsewhere in the stage to a removed step are corrected. The split of the stage into step files stays outside this epic. Its owner is now #1328, because #1286 was closed as not planned. **Why:** #1309 kept the labels and the stub's line as inputs, so the stage must still choose them. The command does the rest. It reads the deferral floor from the promoted stub before the stub's text is replaced. It posts the decisions comment once, sets the needs-design label from the recorded complexity, notes the epic's repository on the draft, and attaches the assets. **Refuted alternative:** none
- **D5 — The report repeats the result, and adds only what the result does not hold (#1399).** The epic, stories, sequence, stub, assets, remaining steps and "this call or an earlier one" come from the result. The feature, title, complexity and story types come from the draft, read before the filing call. From the result's warnings, the stage passes on only those that state a problem or something for the lead to do, such as saved settings to commit. An incomplete result is reported as incomplete, with each remaining step and the way to finish. **Why:** The run folder is gone after a complete filing. The result's warnings also contain ordinary progress lines, for example a count that ends in "0 failed". **Refuted alternative:** none
- **D6 — A partly filed run is recognised by what its folder records (#1399).** The three signs under "Starting a session" decide. The remaining steps come from a checking call, made only on runs that show one of the signs. A stub's missing unplanned label is judged only after the run folders were searched for that number. If the checking call is refused, the stage still names the run, gives the reason, and says it cannot be finished until that is mended. **Why:** The command saves the epic's number on the derived body first and copies it to the draft afterwards. A stop in between leaves a draft without a number, and today's offer would ask for the approval again. A feature issue can also exist before any epic does. From the first write on, the approved text is fixed, so a second approval would change nothing. **Refuted alternative:** Look only at the number on the draft, as the story's Notes describe. It is simpler. It lost because it misses the runs that stopped between the first write and that copy.
- **D7 — One question at the start, and `finish` is the consent (#1399).** All offers are made in one question, partly filed runs first. `finish` leads straight to the filing call. For an older-stage run, the stage first writes the labels of the missing stories and the decisions text into the caller's file, taken from what that folder holds. The resume option skips the question only when exactly one run can be continued and it is an unfiled draft. On `new`, the run gets a folder name not in use. If the lead typed the number of the stub that the run already promoted, `new` ends with today's answer that the issue is already planned. **Why:** Two questions in a row would hide one choice behind the other. A finish writes to GitHub, so it always needs an answer. Folder names come from the description, so the same description would otherwise reopen the partly filed folder. **Refuted alternative:** Let the resume option finish a single partly filed run without asking. It saves the lead one answer. It lost because that answer is the consent to the remaining writes.
- **D8 — A separate fix, merged first, lets the eval tasks judge the command (#1399).** This epic changes neither the harness nor the command. A separate fix does, and it is merged before #1317 starts. In that fix the stand-in learns to answer reads it cannot answer today: an issue's type, output printed as JSON, and the plain comments view of #1392. The command posts the decisions comment with the same GitHub call the stage uses today. No grader changes. The lead chose this over widening the scope of #1317. **Why:** The stand-in never falls back to a canned answer for an issue the run itself wrote, so the command's reads after filing stay unanswered whatever a task declares. The discovery task's grader recognises only the comment call the stage uses today. Without the fix, AC5 of #1317 cannot be met. **Refuted alternative:** Make both changes inside #1317. One epic would then deliver everything. It lost because it widens a scope that excludes the harness and the command's code.
- **D9 — Separate repositories for epics and stories are refused, with no fallback (#1399).** When the command refuses because epics and stories go to different repositories, the stage reports both repositories and #1394, files nothing and keeps the run folder. The hand-written filing steps are not kept for these teams. Once #1394 is fixed and the command's refusal is lifted, the kept draft can be resumed. **Why:** The record of #1309 says this epic must keep a way for these teams to file. Today's steps are not a working way. According to #1394, the batch either stays incomplete on every repeat, or links the stories under an unrelated issue and may edit that issue. Keeping the steps would also break AC2 of #1317 and most of the size reduction. The lead accepted the refusal. **Refuted alternative:** Fix #1394 before this epic. It is the real repair, and no team would lose filing. It lost because every other team would wait for a change to a filer that every batch uses.
- **D10 — The new eval task names the finish answer to the existing consent grader (#1399).** The task calls its one scripted stop "finish" and gives that name to the consent grader. The grader already takes the name of the stop as an input. The task starts with an ordinary description, not a stub number. Its folder holds what the command leaves when the create of one story fails. An ordinary spec makes a checking call on that folder and expects exactly that story to be missing. The task adds its own small check that the created titles are exactly the missing ones. **Why:** The shared graders count creates but cannot tell a missing story from a filed one created again in its place. The spec keeps the seeded files in step with the command. On the stage before #1319 no such question exists, so the script reports the "finish" stop as never fired. **Refuted alternative:** Start the task from a promoted stub. It would also prove the case of the lost unplanned label. It lost because a promotion creates no epic issue, so the check for a second epic would prove nothing.
- **D11 — The kept comparison shows the size after this epic beside two earlier sizes (#1399).** The comparison gives the stage file's lines and bytes beside the baseline, 1,320 lines and 132,793 bytes, and beside the counts kept for #1283, 1,293 lines and 119,235 bytes. It also gives the size of the two sections this epic replaces, which hold 23,657 bytes today. **Why:** The epic's metric compares those sections with 26,904 bytes. #1283 already brought them below that, so the metric is met before any work starts. **Refuted alternative:** none
- **D12 — Removed reasons go to the existing design document (#1399).** A sentence of Phase 6 that only says why a step was designed so moves, in its own words, under the Phase 6 heading of the design document of #1283. Sentences that only told the model how to do a removed step are deleted. Entries already in that document that point to a removed step number are corrected. **Why:** The design document exists and no instruction loads it. The command's code does not hold these reasons. **Refuted alternative:** none
- **D13 — The change ships as one minor release (#1399).** One version increase and one changelog entry cover the epic. The entry names the epic stage and says, in a lead's words, that a partly filed run can now be finished, that filing is done by the command, and that separate epic and story repositories are refused until #1394 is fixed. **Why:** The release rule asks for a minor release when a stage decides something differently. The refused setup did not work before, so no working pipeline breaks. **Refuted alternative:** A major version, because one setup is now refused by name. It would warn those teams more loudly. It lost because no working pipeline breaks.
- **Offered reading list stays for the command (#1318): the stage no longer removes reading-list.json before the checking call, and on a resumed draft it runs nexus reading-list --input first.** (a decision stub the verdict on sameera/nexus#1402 confirmed). **Why:** The command needs the offered list to apply a typed number that names a page, and a stale offer would overwrite a hand-added page. **Refuted alternative:** Keep removing it and apply page flips with reading-list --apply in the stage.
- **Finishing splits on the filing record's written flag (#1319): a partly filed run without it is treated as left by the stage before nexus epic-file.** (a decision stub the verdict on sameera/nexus#1402 confirmed). **Why:** The command sets the flag before its first write, so a run without it has no approved content held by the command. **Refuted alternative:** Test for a missing epic-filing.json, which misses a run whose record holds only a selection.
- **Seed the finish task from a real stopped run, with the epic and one story held as canned issues.** (a decision stub the verdict on sameera/nexus#1402 confirmed). **Why:** A hand-written filing record would drift from the command's format, and two missing stories show that each one is created once. **Refuted alternative:** Have the task build the folder by running the command during seeding.
- **The full printed comparison is a comment on story #1321, and the changelog entry holds the stage file's sizes.** (a decision stub the verdict on sameera/nexus#1402 confirmed). **Why:** It repeats the pattern of #1308, and the run folders it is printed from live outside the checkout. **Refuted alternative:** Commit the printed comparison as a file in the repository.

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
- G29 — named test passed at the head
- G30 — named test passed at the head
- G31 — named test passed at the head
- G32 — named test passed at the head
- G33 — named test passed at the head
- G34 — named test passed at the head
- G35 — named test passed at the head
- G36 — named test passed at the head
- G37 — named test passed at the head
- G38 — named test passed at the head
- G39 — named test passed at the head
- G40 — named test passed at the head
- G41 — named test passed at the head
- G42 — named test passed at the head
- G43 — named test passed at the head

## Waived Stories

none

## Deferred Scope

none
