---
title: "Close Record: Run /nxs.epic end to end in an eval harness with scripted gate answers"
epic: "#1281"
feature: "Epic Stage"
date: 2026-12-20
nexus_version: 1.53.0
analyze: ran 2026-12-20 @ 409f85fc82ddfa93fbec7fe5475c7faa5f7426cf
record: "#1339"
record_hash: 1157273163c914d3071d77db50d97af78ee38d9d7a723fed1f50bb978c7aff27
range:
  - repo: sameera/nexus
    pr: 1340
    base: c49ef8f27a7013eab40cf4e8c2f365ca410d2408
    head: e2eb013b92e45cdea8bd78ef03a5c0791dec9c00
story_ranges:
  - story: "#1287"
    ranges:
      - { repo: sameera/nexus, pr: 1340, base: c49ef8f27a7013eab40cf4e8c2f365ca410d2408, head: e2eb013b92e45cdea8bd78ef03a5c0791dec9c00 }
  - story: "#1288"
    ranges:
      - { repo: sameera/nexus, pr: 1340, base: c49ef8f27a7013eab40cf4e8c2f365ca410d2408, head: e2eb013b92e45cdea8bd78ef03a5c0791dec9c00 }
  - story: "#1289"
    ranges:
      - { repo: sameera/nexus, pr: 1340, base: c49ef8f27a7013eab40cf4e8c2f365ca410d2408, head: e2eb013b92e45cdea8bd78ef03a5c0791dec9c00 }
  - story: "#1290"
    ranges:
      - { repo: sameera/nexus, pr: 1340, base: c49ef8f27a7013eab40cf4e8c2f365ca410d2408, head: e2eb013b92e45cdea8bd78ef03a5c0791dec9c00 }
landed_check:
  - story: "#1287"
    result: unchanged
    prs:
      - { repo: sameera/nexus, pr: 1340, result: unchanged }
  - story: "#1288"
    result: unchanged
    prs:
      - { repo: sameera/nexus, pr: 1340, result: unchanged }
  - story: "#1289"
    result: unchanged
    prs:
      - { repo: sameera/nexus, pr: 1340, result: unchanged }
  - story: "#1290"
    result: unchanged
    prs:
      - { repo: sameera/nexus, pr: 1340, result: unchanged }
---

# Close Record: Run /nxs.epic end to end in an eval harness with scripted gate answers

## Key Decisions

- **D1 — A new trial folder per trial, kept after the trial (#1339).** Each trial owns a new, uniquely named trial folder holding its scratch repository, trial home, trial config directory, transcript and journal. It sits under a per-user directory outside the checkout and outside the system temporary directory. The harness never reuses or deletes it. **Why:** #1287's second criterion needs a second trial to find nothing from the first, and a new folder gives that by construction, also when #1282 runs trials at the same time. Graders read the records after the trial, so the records must stay. The system temporary directory on this machine holds a stray git directory that changes repository resolution, and the checkout is excluded by #1287's fourth criterion. **Refuted alternative:** One reusable scratch repository per task, reset before each trial. It is cheaper and leaves one folder per task, but a reset that misses a path, such as a planning run folder or a runtime file in home, silently breaks isolation, and two trials of one task could not run at once.
- **D2 — An allowlisted environment with an empty home (#1339).** The trial's environment is built from an allowlist, not inherited. Home is the trial home, the Claude configuration directory is the trial config directory, the path puts the fake gh first and the Nexus shim second, and exactly one credential variable is passed. No GitHub token or `gh` configuration is passed. **Why:** The stage's shell can rebuild the path from a profile in home. On this machine that profile puts a globally installed release `nexus` on the path, and the real `gh` is on the system path. An empty home also keeps the maintainer's own instructions, memory and settings out of the trial, which isolation and repeatable results both need. **Refuted alternative:** Inherit the maintainer's environment and only put the fakes first on the path. It keeps the subscription login and needs no credential variable, but a sourced profile can reorder the path, and it would leak a GitHub token and the maintainer's instructions into every trial.
- **D3 — Components as pointers into the checkout, and `nexus` from source (#1339).** Components reach the trial as pointers into the checkout's working tree, written into the trial config directory by the existing install-from-checkout command. The `nexus` the stage runs is a shim that runs the checkout's command from source. **Why:** Pointers make uncommitted edits live and reuse the installer the maintainer's own loop uses, so no second install path can drift. Running from source avoids a stale build, because the linked build reflects a library change only after a rebuild. Building a release would write into the checkout's build output. **Refuted alternative:** Copy a snapshot of the authored components into the trial config directory at trial start. It also follows uncommitted edits, is immune to edits made during a trial and cannot write through to the checkout, but it is a second install path the harness would have to keep matched to the installer.
- **D4 — One permission check on every tool call (#1339).** The harness drives the stage through the Agent SDK in the normal permission mode. A per-tool callback answers question-tool calls from the gate script, refuses file writes and edits outside the trial folder, refuses web tools and allows every other tool. Each trial has a time limit, and running out ends it as a named failure. **Why:** One callback is the single place where both the gate answers and the write boundary can live. Refusing web tools closes the one path to GitHub that does not go through `gh`. The time limit gives an unattended run a defined end. **Refuted alternative:** Bypass-permissions mode with only the question tool handled. It is simpler, but the write boundary and the question routing would then depend on a mode built to skip per-call checks.
- **D5 — Scripts match stops by option labels, in order (#1339).** The gate script is an ordered list of stops. Each question has a matcher that uses the option labels first and otherwise a text pattern and position, optionally the exact options the gate must offer, and an answer by option label or by position. Only the next unconsumed entry can match. A mismatch refuses the call and interrupts the run at once. Entries left unconsumed when the run ends fail the trial, each named. **Why:** The stage's interaction convention fixes option labels, while the question text is written by the model and changes every run. Interrupting at once means a stop the script does not expect never leads to filing, which #1290's fifth criterion relies on. One entry per stop lets the intent-mode approval stop be answered together. **Refuted alternative:** Match questions by their text, normalised or by pattern. Text is what a reader recognises, but the stage rewrites it each run, so a pattern loose enough to survive would also match the wrong gate.
- **D6 — One ordered journal for gate answers and GitHub calls (#1339).** Gate entries and GitHub-call entries go to one append-only, ordered journal per trial. The gate record and the GitHub call record are views of it. #1287 creates the journal and the transcript in the trial folder. **Why:** #1289's fourth criterion needs, for each call, the gate answers that came before it. Append order is the real order: a gate entry is written before the callback returns, so before the stage can make any call that follows the answer. Creating the journal in #1287 lets #1288 and #1289 add to it without depending on each other. **Refuted alternative:** Separate gate and call files with timestamps, merged by time when read. Each story would own its own file, but timestamps from different processes can tie or skew, and a grader would have to guess the order.
- **D7 — A fake gh with no memory, answering from canned routes (#1339).** The fake gh records each call with its arguments, working directory, input and the content of any named body file read at call time. It answers from the task's ordered canned table in the route convention the repository's existing fakes use, with creates taking numbers from a canned sequence. A call with no matching route exits with a failure naming the call, its entry is marked unmatched, the run continues and the verdict fails. **Why:** A program named `gh` first on the path is the only seam that reaches both the model's own calls and the calls `nexus` commands start, since every filing command and the resolver run `gh` by bare name. Reading body files at call time keeps what was sent after the stage deletes its run folder. Letting the run continue records what the stage does after a GitHub failure. **Refuted alternative:** A fake that remembers the issues it created and answers later reads from that memory. Tasks would need far fewer canned answers, but it is a second GitHub implementation to keep correct, and its mistakes would look like stage failures.
- **D8 — Prove the filing commands' use of the fake without a model (#1339).** The ordinary test run runs the real filing commands against the fake gh in a scratch repository, with no model, and checks that every call they make is recorded and that canned numbers reach their later calls. **Why:** The epic's assumption that a fake `gh` first on the path is used is unproven, and the half of it that concerns `nexus` commands can be proven for free and every time. This leaves the paid trial to prove only the stage's own calls, and it lists the calls the first task's canned table needs. **Refuted alternative:** Rely on #1290's trial alone as the proof. No extra test is needed, but every gap in the canned table then costs a paid, slow and variable trial to find.
- **D9 — Trials run only under a separate eval target (#1339).** Trial files are collected only by a separate eval target whose configuration file name neither the ordinary test discovery nor the root project list matches. The harness's deterministic tests stay in the ordinary run and make no model calls. The eval target refuses to start a trial without a credential and names it. **Why:** #1287's fifth criterion must hold even when the maintainer's shell has a credential set, and keeping trial files out of the ordinary run's collection is the only guard that does not depend on the environment. **Refuted alternative:** Keep trial files in the ordinary run and skip them when no credential or opt-in variable is set. It needs one target and less configuration, but a maintainer with a credential exported would start paid trials on every ordinary run.
- **D10 — A before-and-after fingerprint of the maintainer's checkout and account (#1339).** Each trial takes a boundary fingerprint before and after it runs, covering the checkout's working tree and the account's settings files and Nexus install location. Any difference fails the trial and names what changed. **Why:** #1287's fourth criterion is a promise about the outcome, and D1 to D4 keep the trial away from the checkout and account but cannot refuse a shell write. The fingerprint is narrow on purpose, because session history and runtime state change while other sessions run, and including them would fail every trial. **Refuted alternative:** Rely on isolation alone and check nothing. Nothing would ever fail falsely, but a write through a component pointer or a shell command would go unseen.
- **D11 — The first task declares settings that keep its GitHub calls few (#1339).** The first task's seed declares label classification, no project target, features recorded in the docs tree, a single repository and no assets. Its input is a small, fully specified capability description written so that sizing lands at S or M and drafting leaves no open question. Its script is one stop: the approval answered "approve" and the feature question answered by the first option. **Why:** The concept pages say the default classification and project discovery find things through live calls, each of which would need a canned answer, and declared settings remove them. Under the docs-tree feature setting the feature question files no feature issue. An S or M intent-mode run of today's stage has exactly one stop. **Refuted alternative:** Use the default settings with nothing declared, the most common adopter case. It would prove the path most adopters take, but discovery calls multiply the canned table, and the first task exists to prove the harness; #1282 owns coverage.
- **D12 — #1290 is done on one pass and one negative control (#1339).** #1290 is done on one passing trial of the approve-all task and one trial of the same task with the approval stop removed from its script, which fails at the approval question with zero creates. Graders find the epic and story creates and each story's link to the epic from the call shapes the current filing commands use, which D8 lists. Repeat runs and pass rates are left to #1282. **Why:** The epic puts three trials per task and the all-pass rate in #1282. One pass plus the negative control proves both parts the epic names. **Refuted alternative:** Require a number of passing trials out of several before #1290 closes. It would show the result is stable, but it is the repeat-run measure the epic gives to #1282, and it multiplies cost before the harness is proven.
- **D13 — Trials run on the maintainer's subscription through a token, and record their model (#1339).** A trial runs on the maintainer's Claude subscription. Its credential is a long-lived subscription token that the maintainer creates once with the Claude command line and sets for the eval target, passed through as the trial's one credential variable. An API key is accepted instead when the maintainer sets one. The maintainer's login file is never copied into a trial. A trial runs on the agent runtime's default model unless the eval run names another, and each trial's result records the model it ran on. **Why:** The maintainer's account has a subscription, and trials should use it, as the lead decided. D2 keeps the maintainer's login out of the trial, so a credential must be passed explicitly. A login file copied into a trial could refresh its sign-in during the trial and end the sign-in the maintainer's own sessions use, and the copy would stay on disk in the kept trial folder. Recording the model lets #1282 compare results across runs. **Refuted alternative:** Copy the maintainer's login file into the trial config directory at trial start. It needs no setup step, but a sign-in refresh inside the trial can end the maintainer's own sign-in, and the copied credential stays in every kept trial folder.
- **Harness lives in its own library, libs/eval-harness, with a separate vitest.eval.config.mts** (a decision stub the verdict on sameera/nexus#1340 confirmed). **Why:** The root project list matches only libs/*/vitest.config.mts, so a differently named config keeps trial files out of the ordinary run. **Refuted alternative:** Trial files inside portable-tools gated by an environment variable.
- **Agent SDK loaded by dynamic import inside the default query; the runner takes the query function as an option** (a decision stub the verdict on sameera/nexus#1340 confirmed). **Why:** The ordinary run can exercise the runner with a fake query: zero model calls, no SDK load. **Refuted alternative:** Static import of the SDK in the runner.
- **Gate script is a field of the task, answered by one gate per trial** (a decision stub the verdict on sameera/nexus#1340 confirmed). **Why:** Keeps each trial's script state separate and puts the result reasons beside the other verdict reasons. **Refuted alternative:** A caller-supplied onQuestion option.
- **Fake gh runs the checkout's TypeScript through tsx, config in a file beside it** (a decision stub the verdict on sameera/nexus#1340 confirmed). **Why:** One implementation shared by the trial and the ordinary-run specs; the allowlisted environment has no variable to carry the config. **Refuted alternative:** A self-contained generated JS program.
- **A route whose canned sequence ran out no longer matches** (a decision stub the verdict on sameera/nexus#1340 confirmed). **Why:** An extra create must fail loudly rather than repeat the last number. **Refuted alternative:** Repeat the last result.
- **First task's canned table uses one create sequence and pattern reads** (a decision stub the verdict on sameera/nexus#1340 confirmed). **Why:** The story count of an S or M draft is not fixed, and numbers by position keep every later call tied to its create. **Refuted alternative:** Separate epic and story routes with fixed numbers.
- **The first task's trials live in a .eval.ts file; the ordinary run drives the same task with a stand-in stage** (a decision stub the verdict on sameera/nexus#1340 confirmed). **Why:** The graders and verdicts are proven on every ordinary run without a model; the paid trial proves only the stage. **Refuted alternative:** Prove the graders only through the paid trial.
- **The epic's address read gets one canned route per canned number** (a decision stub the verdict on sameera/nexus#1340 confirmed). **Why:** The fake gh answers from a fixed table with no templating, and a per-number route keeps the README link tied to the issue actually filed. **Refuted alternative:** Teach the fake gh to echo the matched number into its answer.

## Deviation Rationale

none

## Named-Test Results

- G1 — named test passed at the head
- G2 — named test passed at the head
- G3 — named test passed at the head
- G4 — named test passed at the head
- G5 — named test passed at the head
- G6 — named test passed at the head
- G7 — no named test result shown
- G8 — named test passed at the head
- G9 — named test passed at the head
- G31 — named test passed at the head
- G10 — named test passed at the head
- G11 — named test passed at the head
- G12 — named test passed at the head
- G13 — named test passed at the head
- G14 — named test passed at the head
- G15 — named test passed at the head
- G16 — no named test result shown
- G17 — named test passed at the head
- G18 — named test passed at the head
- G19 — named test passed at the head
- G20 — named test passed at the head
- G21 — named test passed at the head
- G22 — no named test result shown
- G23 — no named test result shown
- G24 — named test passed at the head
- G25 — named test passed at the head
- G26 — named test passed at the head
- G27 — named test passed at the head
- G28 — named test passed at the head
- G29 — named test passed at the head
- G30 — named test passed at the head

## Waived Stories

none

## Deferred Scope

none
