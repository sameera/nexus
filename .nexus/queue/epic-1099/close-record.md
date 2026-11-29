---
title: "Close Record: nexus implement builds one story per session from a deterministically resolved epic"
epic: "#1099"
feature: "Unattended Epic Implementation"
date: 2026-11-29
nexus_version: 1.25.0
analyze: ran 2026-11-29 @ 3a2c2fec3d83478f2d952ef086f9396d47ef2142
record: "#1106"
record_hash: 541d477fccaa692becf9b5cf842be3c3ac48aaa210cf41ee2f5c21297376a1cd
range:
  - repo: sameera/nexus
    pr: 1107
    base: ff2d7df7fb1270996e0ad5bad33337c4239f200b
    head: 87a9dd6b8764c625481aeb0b7a6987110a412457
story_ranges:
  - story: "#1100"
    ranges:
      - { repo: sameera/nexus, pr: 1107, base: ff2d7df7fb1270996e0ad5bad33337c4239f200b, head: 87a9dd6b8764c625481aeb0b7a6987110a412457 }
  - story: "#1101"
    ranges:
      - { repo: sameera/nexus, pr: 1107, base: ff2d7df7fb1270996e0ad5bad33337c4239f200b, head: 87a9dd6b8764c625481aeb0b7a6987110a412457 }
  - story: "#1102"
    ranges:
      - { repo: sameera/nexus, pr: 1107, base: ff2d7df7fb1270996e0ad5bad33337c4239f200b, head: 87a9dd6b8764c625481aeb0b7a6987110a412457 }
  - story: "#1103"
    ranges:
      - { repo: sameera/nexus, pr: 1107, base: ff2d7df7fb1270996e0ad5bad33337c4239f200b, head: 87a9dd6b8764c625481aeb0b7a6987110a412457 }
  - story: "#1104"
    ranges:
      - { repo: sameera/nexus, pr: 1107, base: ff2d7df7fb1270996e0ad5bad33337c4239f200b, head: 87a9dd6b8764c625481aeb0b7a6987110a412457 }
  - story: "#1105"
    ranges:
      - { repo: sameera/nexus, pr: 1107, base: ff2d7df7fb1270996e0ad5bad33337c4239f200b, head: 87a9dd6b8764c625481aeb0b7a6987110a412457 }
landed_check:
  - story: "#1100"
    result: unchanged
    prs:
      - { repo: sameera/nexus, pr: 1107, result: unchanged }
  - story: "#1101"
    result: unchanged
    prs:
      - { repo: sameera/nexus, pr: 1107, result: unchanged }
  - story: "#1102"
    result: unchanged
    prs:
      - { repo: sameera/nexus, pr: 1107, result: unchanged }
  - story: "#1103"
    result: unchanged
    prs:
      - { repo: sameera/nexus, pr: 1107, result: unchanged }
  - story: "#1104"
    result: unchanged
    prs:
      - { repo: sameera/nexus, pr: 1107, result: unchanged }
  - story: "#1105"
    result: unchanged
    prs:
      - { repo: sameera/nexus, pr: 1107, result: unchanged }
---

# Close Record: nexus implement builds one story per session from a deterministically resolved epic

## Key Decisions

- **D1 — The command passes the resolved epic to every session as facts (#1106).** every session prompt (planning, story, as-built and fix) states the resolved epic's location and the record number, or that there is no record. No prompt asks the agent to resolve the epic. **Why:** the command already resolves the epic in preflight. Asking the agent to do it again spends the most expensive model's tokens and loads the skill into a long session, which was 13% of measured usage. **Refuted alternative:** none
- **D2 — A test over the shipped components blocks any invocation of the epic-resolve skill (#1106).** the existing scan of what components invoke is extended. It fails, naming the component, when any shipped command, skill or implement prompt invokes the epic-resolve skill. Every place that resolves an epic names the resolver command instead, including prose mentions. **Why:** the stage commands already call the resolver command. The remaining invocations are in the implement prompts and in prose that names the skill. A test keeps the fix from coming back. **Refuted alternative:** delete the skill so that no invocation can resolve. It lost because a lead's or an adopter's prompt that names the skill would then fail with nothing pointing it to the command. D6 keeps a short note instead.
- **D3 — One fresh session per story, run in sequence by the command (#1106).** the command starts one story session per missing story, in blocked-by order, and each prompt names only that story. A blocked final message stops the run before the next story. The claude and codex harnesses go through the same loop and the same outcome reading; only the session launch differs. The single build session and its branch watcher are retired. **Why:** each story is written from a context that holds only that story. The command, not a prompt, controls the order and the stopping. **Refuted alternative:** keep one session and reset its context between stories. It lost because neither harness offers a reset the command can enforce, and the command could not check a story before the next one starts.
- **D4 — The command checks each story itself, with a local suite run, before it pushes (#1106).** a story is done only when there is exactly one new commit since the last checked commit, its Closes line names that story, the existing commit-format rules pass, and the declared test command exits 0 in the checkout at that commit. Only then is the commit pushed. The draft pull request opens at the first pushed story. The per-story suite run is local and posts no test-run comment, so the ready rule and the run before analyze are unchanged. **Why:** the run's guarantees stop depending on a prompt being followed. Pushing only after the check means no unchecked commit is published. **Refuted alternative:** post a test-run result on the pull request for each story. It would leave an auditable trail. It lost because it adds one comment per story, and the ready rule needs a result only for the head that analyze judges.
- **D5 — Story sessions run on the implementing model; planning, as-built and fix rounds run on the planning model (#1106).** the claude harness's implementing model gets a built-in default, beside the planning model's existing one. Each built-in is an alias that tracks the newest model of its line, held in one place in the command's settings, and no stage, prompt or check names a model; each says planning model or implementing model. Fix rounds move from the implementing model to the planning model. The planning-model option becomes valid without the retroactive option, because it now reaches fix rounds. A model passed through to the harness still wins for story sessions and fix rounds, as it does today. The run prints a model report for every stage. The codex harness has no built-in: a codex setting keeps its configured value, and nothing set means no model is passed. The release flags the new defaults to adopters in a minor-version changelog entry. **Why:** the epic's goal is that writing code stops costing what judgment costs. A fix round has to judge what an analyze item really asks and whether fixing it would contradict the record, so it goes with judgment. **Refuted alternative:** keep fix rounds on the implementing model, as #1041 decided. It is cheaper per round. It lost because #1104 asks for the stronger model on fixes, and a weaker fixer that misreads an item spends rounds against the cap.
- **D6 — The skill shrinks to a usage note, and its rationale moves to repository documentation (#1106).** the epic-resolve skill keeps only the command's usage, its output shape and its exit codes. The rationale it held moves into repository documentation that the resolver's maintainers read before the skill text is cut. **Why:** a session that still loads the skill pays for a few lines, and nothing the resolver guarantees is lost. **Refuted alternative:** stop shipping the skill. It removes the cost entirely. It lost on discoverability, for the reason given in D2.
- **D7 — A failed story check leaves the published branch at the last checked commit (#1106).** when a story check fails, the command does not push. It moves the local run branch back to the last checked commit and keeps the rejected work under a named local reference, which the stop message reports. A re-run therefore rebuilds that story and never treats a failing commit as done. **Why:** today a resume counts any commit that claims a story as built and pushes a local branch that is ahead of the remote. Left that way, a re-run would publish a commit whose suite failed and skip the story. **Refuted alternative:** leave the commit in place and have the re-run's preflight refuse until the lead removes it. It never moves a branch. It lost because every failing story would then need a manual history edit before a re-run.
- **The run keeps its own copy of the resolved epic at .nexus/tmp/epic-<N>/implement-epic.md, apart from the epic.md analyze rewrites** (a decision stub the verdict on sameera/nexus#1107 confirmed). **Why:** Analyze's live resolve would otherwise change what fix rounds read, the opposite of D1's trade-off **Refuted alternative:** Forbid analyze to resolve, so the gate judges a stale epic
- **Analyze gets the resolved facts but keeps its live resolve; the as-built re-read writes the file again** (a decision stub the verdict on sameera/nexus#1107 confirmed). **Why:** A frozen file would say 'no record' after an as-built record while every prompt names one **Refuted alternative:** Freeze the file and forbid analyze to resolve
- **The resolver-skill mention scan lives in the existing invocation scanner and reads every line, prose included** (a decision stub the verdict on sameera/nexus#1107 confirmed). **Why:** D2 says the existing scan is extended, and a prose mention sends a reader to the skill as surely as an invocation **Refuted alternative:** A separate retired-skill module
- **No new preflight refusal for an un-ignored resolved epic; the uncommitted-changes refusal names it** (a decision stub the verdict on sameera/nexus#1107 confirmed). **Why:** The record keeps the preflight's order and refusals **Refuted alternative:** A separate refusal
- **Each story session writes named tests for its own decisions' guarantees; the last story covers every guarantee still untested** (a decision stub the verdict on sameera/nexus#1107 confirmed). **Why:** Otherwise every session would test every guarantee, or preserved behaviour would go untested **Refuted alternative:** The epic-wide rule in every story prompt
- **A failed push or draft-PR call after a passing story stops the run instead of retrying** (a decision stub the verdict on sameera/nexus#1107 confirmed). **Why:** With the push between sessions there is no next commit to retry at, and G12 needs the commit published first **Refuted alternative:** Retry a fixed number of times
- **The story check also requires a clean working tree** (a decision stub the verdict on sameera/nexus#1107 confirmed). **Why:** G10 needs the suite to pass at the commit, not over uncommitted edits **Refuted alternative:** Stash, run, restore
- **Rejected work, uncommitted edits included, goes under refs/nexus/rejected/epic-<N>/story-<S>** (a decision stub the verdict on sameera/nexus#1107 confirmed). **Why:** D7 asks for one named local reference; a ref outside refs/heads is never pushed **Refuted alternative:** A git stash entry beside a ref
- **Any stop between a story session's end and its passing check sets its work aside like a failed check** (a decision stub the verdict on sameera/nexus#1107 confirmed). **Why:** G7: a re-run must not count an unchecked claiming commit as built **Refuted alternative:** Rewind only on a failed check
- **The self-push check runs first, and a story commit that closes anything besides its own story fails the check** (a decision stub the verdict on sameera/nexus#1107 confirmed). **Why:** A session that pushed then ended blocked would leave unchecked work a re-run counts as built; GitHub reads closing keywords anywhere **Refuted alternative:** Read the remote last and match only whole Closes lines
- **The model report is printed once, in the preflight, one line per stage** (a decision stub the verdict on sameera/nexus#1107 confirmed). **Why:** G16; the lead can stop a run on the wrong model before any session **Refuted alternative:** Print the model on each stage header
- **The resolver's rationale moves to docs/features/issue-sourced-planning/epic-resolver.md, linked from that feature's README** (a decision stub the verdict on sameera/nexus#1107 confirmed). **Why:** The resolver is issue-sourced planning's shared base; a repo path would not resolve in adopters' checkouts **Refuted alternative:** A page under docs/system/
- **A re-run checks every commit the remote does not hold before it builds on them: the suite at each with HEAD detached, published before the first story session; a failing story commit is set aside under its rejected ref** (a decision stub the verdict on sameera/nexus#1107 confirmed). **Why:** D4 says no unchecked commit is published, and a run stopped during a story's suite leaves exactly such a commit only in the local copy **Refuted alternative:** Set every local-only commit aside and rebuild its story

## Deviation Rationale

- **Departs from record #1106 D5 — sameera/nexus#1107 DV2.** Fix rounds run on planningModel ?? implementingModel, so a Codex run that sets only an implementing model runs fix rounds on it. D5 moves fix rounds to the planning model and passes no model on Codex when none is set, and the 1.25.0 changelog says fix rounds now always follow the planning model. **Why:** Follow on created: #1109 **Accepted by:** @sameera (https://github.com/sameera/nexus/pull/1107#issuecomment-7262787363)

## Guarantee Evidence

- G1 — tested
- G2 — tested
- G3 — tested
- G4 — tested
- G19 — tested
- G20 — tested
- G5 — tested
- G6 — tested
- G7 — tested
- G8 — tested
- G9 — tested
- G10 — tested
- G11 — tested
- G12 — tested
- G13 — tested
- G14 — tested
- G15 — tested
- G16 — tested
- G17 — tested
- G27 — tested
- G18 — tested
- G21 — tested
- G22 — tested
- G23 — tested
- G24 — tested
- G25 — tested
- G26 — tested

## Waived Stories

none

## Deferred Scope

none
