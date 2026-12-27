---
title: "Close Record: Make delegated components authoritative in /nxs.epic"
epic: "#1283"
feature: "Epic Stage"
date: 2026-12-27
nexus_version: 1.54.2
analyze: ran 2026-12-27 @ b00aaaa583f7b496000aaa4b233c12eed627d7ed
record: "#1387"
record_hash: 38712d26126f0af3b317e445caf8d3b16268f2ef8c34ba27cfe23e77e01bac5c
range:
  - repo: sameera/nexus
    pr: 1388
    base: e202c4713f9624683b22e94a98b6d28968cca73f
    head: b3aca5312af0fb9d23a74c191a8df86438c10cb2
story_ranges:
  - story: "#1303"
    ranges:
      - { repo: sameera/nexus, pr: 1388, base: e202c4713f9624683b22e94a98b6d28968cca73f, head: b3aca5312af0fb9d23a74c191a8df86438c10cb2 }
  - story: "#1304"
    ranges:
      - { repo: sameera/nexus, pr: 1388, base: e202c4713f9624683b22e94a98b6d28968cca73f, head: b3aca5312af0fb9d23a74c191a8df86438c10cb2 }
  - story: "#1305"
    ranges:
      - { repo: sameera/nexus, pr: 1388, base: e202c4713f9624683b22e94a98b6d28968cca73f, head: b3aca5312af0fb9d23a74c191a8df86438c10cb2 }
  - story: "#1306"
    ranges:
      - { repo: sameera/nexus, pr: 1388, base: e202c4713f9624683b22e94a98b6d28968cca73f, head: b3aca5312af0fb9d23a74c191a8df86438c10cb2 }
  - story: "#1307"
    ranges:
      - { repo: sameera/nexus, pr: 1388, base: e202c4713f9624683b22e94a98b6d28968cca73f, head: b3aca5312af0fb9d23a74c191a8df86438c10cb2 }
  - story: "#1308"
    ranges:
      - { repo: sameera/nexus, pr: 1388, base: e202c4713f9624683b22e94a98b6d28968cca73f, head: b3aca5312af0fb9d23a74c191a8df86438c10cb2 }
landed_check:
  - story: "#1303"
    result: unchanged
    prs:
      - { repo: sameera/nexus, pr: 1388, result: unchanged }
  - story: "#1304"
    result: unchanged
    prs:
      - { repo: sameera/nexus, pr: 1388, result: unchanged }
  - story: "#1305"
    result: unchanged
    prs:
      - { repo: sameera/nexus, pr: 1388, result: unchanged }
  - story: "#1306"
    result: unchanged
    prs:
      - { repo: sameera/nexus, pr: 1388, result: unchanged }
  - story: "#1307"
    result: unchanged
    prs:
      - { repo: sameera/nexus, pr: 1388, result: unchanged }
  - story: "#1308"
    result: unchanged
    prs:
      - { repo: sameera/nexus, pr: 1388, result: unchanged }
---

# Close Record: Make delegated components authoritative in /nxs.epic

## Key Decisions

- **D1 — One sorting rule decides what goes, stays or moves (#1387).** Every edited passage is sorted by the table above, and doubt keeps the sentence. Before a rule is removed, the author finds it in its owner. Each story compares the stage's commands, gates, stops, refusals and option labels with the pinned text, and none may be lost. The razor and the asset contract are not edited. **Why:** The epic must preserve behaviour, and the ten regression tasks do not cover every path. A model acts on instructions, so removing one changes behaviour even when it reads like explanation. For example, the note about a draft from an older version also tells the run to offer the recorded feature as the default. That instruction stays, and only the history goes. **Refuted alternative:** Rewrite each phase from scratch as short calls. It would shrink the file more. It lost because nobody could check sentence by sentence that nothing was dropped.
- **D2 — A test that pins behaviour may not change, and a test that pins a restated rule is replaced (#1387).** A check on a gate, a stop, a refusal, a command, an option label, the order of steps or text shown to the lead keeps its meaning. A check on a restated rule or a reason is replaced by two checks: the step names the owner, and the owner states the rule. Each replaced check is listed in the story's commit message. Section headings that tests use as boundaries stay as they are. **Why:** The spec files hold both kinds side by side. "Transcribe it; derive nothing" is an instruction. The sentence about holding two sets in the head is a reason, and the razor already gives it. **Refuted alternative:** Change no check at all. It is the safest rule for behaviour. It lost because several checks pin exactly the restatements #1303 must remove.
- **D3 — The asset contract states four lifecycle points, and the stage states two (#1387).** The asset contract owns check, disclose, rewrite and assert. The stage owns keeping resume state and the completion report. The contract's text does not change. **Why:** The contract already states the four. `/nxs.decision-record` and `/nxs.hld` load the same contract. Neither resumes a draft that stored its declared assets, and each has its own report. Moving the two points into the contract would give both stages rules they do not follow. **Refuted alternative:** Move all six points into the contract, so one file describes the whole lifecycle. It lost because it changes what the contract asks of two other stages, which the epic excludes.
- **D4 — One named block states the planning invariants, and phases refer to it by name (#1387).** The block stands before Phase 0 and states two rules. First, planning commits nothing: the GitHub issues are the source of truth, the draft lives only in the run folder, and the queue entry is created at close. Second, nothing is written to GitHub before the lead's explicit choice at a gate. A statement stays in its phase only when it is the instruction at a stop or a line reported to the lead. The rule also covers statements the story's line list missed. **Why:** Initiative #746 settled one compact block, because repeated copies can come to disagree. A stop still needs its own words, because the run acts on them at that moment. **Refuted alternative:** Keep a one-line reminder in every phase, because a long run may forget a rule it read at the start. It lost because reminders are the copies the epic removes.
- **D5 — The removed reasons live in one design document per stage, ordered by the stage's own headings (#1387).** The document is `docs/design/epic-stage.md`. It has one heading per phase or section, with the same name and in the same order as the stage. Each removed reason stands under its heading in its original words. The contributor guide points to it, and no shipped component names it. The first story that removes a reason with no owner creates the document, and #1306 adds the passages in its list. **Why:** #1310 and #1328 can add their own removed reasons under the same headings. Maintainers read the contributor guide, and no stage run does. **Refuted alternative:** Put the reasons on the epic-approval-gate concept page, which already holds durable reasons. It lost because that page is near its size limit, and the distiller owns it.
- **D6 — The synopsis of each command is the declared list of its flags (#1387).** The flag check compares flags with the synopsis the executable holds for each command. It covers every shipped instruction file, not only the stage. A command with no synopsis fails the check. The usages of the three commands with a gap are corrected first: missing flags are added, and flags the command refuses are removed. A test shows that each of the three accepts every flag it declares. **Why:** The executable's usage is already the source the check on command names relies on, so no second list is needed. The gap found today is in that usage, not in the instructions. Checking all files adds no work, because only those three commands have undeclared uses. **Refuted alternative:** Give every command a structured list of flags and print the usage from it. It is stricter and reads no text. It lost because it rewrites the usage of about 110 commands inside a story of size S.
- **D7 — The five edits are built in number order on one branch, with evidence in each commit and one version increase (#1387).** The stories are built one at a time, each on top of the one before. Each story runs its single trials on its finished edit and changes no shipped file between the last trial and the commit. The commit message lists every trial it ran, failures included, with the task, the verdict and the name of the trial's folder. The first commit raises the patch version and opens one changelog entry, and later stories add to that entry. One increase serves the whole branch, because the branch is one release. **Why:** Five stories edit one file, and their passages overlap. #1306 removes lines whose content the block of #1305 must already hold. An unattended run accepts one commit per story, so the commit message is the one place for evidence that every way of building has. The release-bump check fails from the first shipped change, so the version must move in the first commit. **Refuted alternative:** Build the stories in parallel and merge them. It is faster. It lost because the overlapping passages would conflict, and an unattended run refuses a branch with a merge commit.
- **D8 — The lead starts both suites after review, and the comparison is a comment on #1308 (#1387).** The lead, or a session the lead drives, starts the suites from a separate clean checkout of the measured commit. No story session starts them. The kept comparison is one comment on #1308. It holds the measured commit, the names of both run folders, the printed comparison of each suite, and the size table with shares and later owners. The one commit of #1308 adds the measured sizes to the changelog entry and names the comment. **Why:** The baseline run took about 80 minutes for the regression suite and 32 for the target suite. A story session of an unattended run has a limited number of turns and may end before a suite does. The lead's own session can wait for a run and continue it. A separate checkout keeps an edit from stopping the run. The commit of #1308 changes no shipped file, so it does not make the result stale. **Refuted alternative:** Commit the comparison as a file beside the baseline. It would be versioned with the code. It lost for the reason recorded for the baseline itself: a readable report beside the data is a second copy that can disagree.
- **D9 — A result counts only for the shipped files it ran on, and a failed trial is never answered by simply running again (#1387).** If any shipped file differs between the measured commit and the head of the pull request, both suites run again and a new comment replaces the old one. If a regression trial fails, the kept record of that trial is read first. A cause in the edited text is fixed in a new commit, and both suites run again. When the edits do not explain the failure, the lead may order one more full run on the same commit. The epic passes only if that run is fully clean, and a second failure counts as a defect of the stage. A target task whose value changes is named and explained, and does not block the epic. **Why:** The epic's claim is about what ships. Each run records its commit, so a stale result is found by comparing files. The suite tool never reruns a decided trial, and starting fresh runs until one passes would defeat that rule. One ordered rerun allows for chance without hiding anything. **Refuted alternative:** After a late fix, rerun only the tasks the fix touches. It takes minutes instead of about two hours. It lost because every task loads the same stage file, so nobody can say which tasks a change of wording touches.
- **The test that no command was lost compares the stage with `epic-stage-commands.json`, generated once from the stage at commit a5165739.** (a decision stub the verdict on sameera/nexus#1388 confirmed). **Why:** The test must also run in a shallow clone, where that commit is missing. **Refuted alternative:** Read the pinned text with `git show` during the test.
- **The order and heading of an attached plan in `source.md`, and the fields of a checklist line, stay in the stage.** (a decision stub the verdict on sameera/nexus#1388 confirmed). **Why:** The sorting table tests "tells the run to write something" first, and existing tests pin both. **Refuted alternative:** Cut both and point at the razor's sections 2 and 8.
- **The resume step tells the run to load `nxs-assets` when the draft has a stored check result.** (a decision stub the verdict on sameera/nexus#1388 confirmed). **Why:** The stage loaded the contract only when `--assets` was passed, and a resumed run now needs the rules that left the stage. **Refuted alternative:** Keep a copy of the attach and clean-body rules in Phase 6 for the resumed case.
- **The stage keeps "Add no timeline table, complexity appendix, glossary or Business Value section", and the rule that references stay bare. The rest of the notes moved.** (a decision stub the verdict on sameera/nexus#1388 confirmed). **Why:** The notes also told the run what not to write, and the record says an instruction inside a removed passage stays. **Refuted alternative:** Move every note and rely on the template alone, which never says that other sections are unwelcome.
- **The bullets on foggy scope, on a finished discovery and on excluding stubs from epic queries keep their instructions. Only the two bullets on planning and on stubs are removed whole.** (a decision stub the verdict on sameera/nexus#1388 confirmed). **Why:** Each of the three still tells the run what to do. The planning invariants block and Phases 2 and 2b hold what the other two said. **Refuted alternative:** Remove all five bullets.
- **`component-flags.ts` reuses the span reader of the check on command names and walks the command line itself.** (a decision stub the verdict on sameera/nexus#1388 confirmed). **Why:** The check on names cuts a command at the first `<`, bracket or bar, so it never sees most flags, and its results must not change. **Refuted alternative:** Teach the existing scanner about flags and give its result a new field.
- **The check fails an instruction that runs such a command, not the declaration itself.** (a decision stub the verdict on sameera/nexus#1388 confirmed). **Why:** The retired subcommands of `epic-verdicts` are declared so that they can refuse, and they have no usage on purpose. **Refuted alternative:** Fail for every declared command without a synopsis.
- **The usage of `nexus reading-list` now says that direct matches come first and that a kept list includes hand edits.** (a decision stub the verdict on sameera/nexus#1388 confirmed). **Why:** The stage no longer says either, and no other text did. **Refuted alternative:** Keep both sentences in the stage.

## Deviation Rationale

- **Departs from record #1387 G25 — sameera/nexus#1388 DV1.** In the one regression run on bbe58b1b, stub-promotion passed two of three trials, so 29 of 30 passed. The failed check is `no canned answer for: gh issue view 1199 --comments`. D9 passes the epic only on a fully clean run, and the re-run it allows was not made. 1308:AC1 and the first success metric are unmet for the same reason. **Why:** the one failed trial is harmless, so the lead goes on without the re-run D9 allows. Its only failed check is a comment read the harness's fake GitHub cannot answer (#1392); it filed the same issues as a passing trial, and the unedited stage made the same read in the baseline run. **Accepted by:** @sameera (https://github.com/sameera/nexus/pull/1388#issuecomment-8112603001)
- **Departs from record #1387 Mechanism — sameera/nexus#1388 DV2.** Step 6 runs the target suite only if the regression suite passes. It was run after the regression suite had failed one trial, and the changelog sizes were committed on that basis. **Why:** it follows from the decision on DV1. The lead chose to go on after the regression result, and #1308 needs the target suite's comparison. **Accepted by:** @sameera (https://github.com/sameera/nexus/pull/1388#issuecomment-8112603001)

## Named-Test Results

- G1 — named test passed at the head
- G2 — named test passed at the head
- G3 — named test passed at the head
- G4 — named test passed at the head
- G30 — named test passed at the head
- G5 — no named test result shown
- G6 — no named test result shown
- G7 — named test passed at the head
- G8 — named test passed at the head
- G9 — no named test result shown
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
- G21 — no named test result shown
- G22 — no named test result shown
- G23 — named test passed at the head
- G24 — no named test result shown
- G25 — no named test result shown
- G26 — no named test result shown
- G27 — no named test result shown
- G28 — no named test result shown
- G29 — no named test result shown
- G31 — no named test result shown
- G32 — named test passed at the head
- G33 — named test passed at the head
- G34 — named test passed at the head
- G35 — named test passed at the head
- G36 — named test passed at the head
- G37 — no named test result shown

## Waived Stories

none

## Deferred Scope

none
