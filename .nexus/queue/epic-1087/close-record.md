---
title: "Close Record: Executable evidence for decision-record guarantees"
epic: "#1087"
feature: "Executable Evidence"
date: 2026-11-29
nexus_version: 1.24.0
analyze: ran 2026-11-29 @ 3cb220540340779841496e59738366893d33d080
record: "#1092"
record_hash: 9e65b886daa74f64cdd5a206cacd70a020d50ede1df516eda123fa4f530d042a
range:
  - repo: sameera/nexus
    pr: 1097
    base: 065f5b0d0fc1ab8c89a4a6811f26cbce0dc418ee
    head: 5a5a0b786c1440a3bbfdaebe3c3fce6a2699a950
story_ranges:
  - story: "#1088"
    ranges:
      - { repo: sameera/nexus, pr: 1097, base: 065f5b0d0fc1ab8c89a4a6811f26cbce0dc418ee, head: 5a5a0b786c1440a3bbfdaebe3c3fce6a2699a950 }
  - story: "#1089"
    ranges:
      - { repo: sameera/nexus, pr: 1097, base: 065f5b0d0fc1ab8c89a4a6811f26cbce0dc418ee, head: 5a5a0b786c1440a3bbfdaebe3c3fce6a2699a950 }
  - story: "#1090"
    ranges:
      - { repo: sameera/nexus, pr: 1097, base: 065f5b0d0fc1ab8c89a4a6811f26cbce0dc418ee, head: 5a5a0b786c1440a3bbfdaebe3c3fce6a2699a950 }
  - story: "#1091"
    ranges:
      - { repo: sameera/nexus, pr: 1097, base: 065f5b0d0fc1ab8c89a4a6811f26cbce0dc418ee, head: 5a5a0b786c1440a3bbfdaebe3c3fce6a2699a950 }
landed_check:
  - story: "#1088"
    result: unchanged
    prs:
      - { repo: sameera/nexus, pr: 1097, result: unchanged }
  - story: "#1089"
    result: unchanged
    prs:
      - { repo: sameera/nexus, pr: 1097, result: unchanged }
  - story: "#1090"
    result: unchanged
    prs:
      - { repo: sameera/nexus, pr: 1097, result: unchanged }
  - story: "#1091"
    result: unchanged
    prs:
      - { repo: sameera/nexus, pr: 1097, result: unchanged }
---

# Close Record: Executable evidence for decision-record guarantees

## Key Decisions

- **D1 — Tests carry an epic-qualified guarantee ID (#1092).** A named test carries the epic's issue number, a colon and the guarantee's ID, with no spaces, such as `1087:G3`, anywhere in its full name. The tag counts only when no letter or digit touches it on either side, so `1087:G30` and `11087:G3` never match `1087:G3`. A test name may carry several tags, such as `(1087:G3, 1087:G5)`, which fits the parenthesised IDs this repository's test names already use. A test that carries only a bare ID, such as `(G3)`, never counts. **Why:** Guarantee IDs restart at G1 in every record. This repository already has many tests named with bare IDs from earlier epics. A bare-ID match would credit an old epic's test to a new epic's guarantee. **Refuted alternative:** Match the bare ID, but only in test files the pull request changed. It needs no new form. It lost because a guarantee kept by an unchanged existing test would be missed, and the check for a test deleted against the base would lose its anchor.
- **D2 — Every guarantee gets a named test, and pure logic gets a property test (#1092).** The implement instructions require at least one named test for every guarantee of the approved record, including those under "Existing behaviour to preserve". A guarantee about pure logic must have at least one property test. That test uses the repository's existing test runner or property-testing library and adds no dependency. A retroactive run is exempt from the naming requirement, because its record and its guarantee IDs do not exist until after the build. Its evidence marks are still computed by the one rule in D9, so a tagged test added in a later fix round can earn `tested`. **Why:** The epic asks for evidence a reader can find by name. Requiring a test even for a guarantee that is hard to test is acceptable: the test check rejects an unfit test, and the guarantee falls to `judged`. Adding a dependency in an unattended run is a choice the approved record never made. One marking rule for every run avoids a second rule and keeps real evidence that a retroactive epic gains later. **Refuted alternative:** Force `judged` for every guarantee of a retroactive run. It matches the epic's current metric text. It lost because it adds a second marking rule and discards evidence that a later fix round really produced.
- **D3 — Nexus runs the suite before every analyze round (#1092).** In an implement run, Nexus runs the test command at the head commit on a clean tree, not the agent. It does so before every analyze round, including in a run that built nothing. The run passes only on exit 0. A failure stops the run, names the failing head, and leaves the pull request a draft. The ready step also requires a passing test-run result for the head of the newest verdict. **Why:** Story #1089 asks for this. Every fix round moves the head, and analyze needs a result for the head it judges, so one run after the build is not enough. **Refuted alternative:** Run the suite once, at the end, before marking the pull request ready. It costs one run instead of one per round. It lost because every intermediate verdict would be marked without a result for its head, and the fix loop would act on verdicts with no evidence.
- **D4 — A missing test command refuses at the preflight (#1092).** The fallback where the implementation agent finds and names the test command is removed. With no command named on the invocation or declared in the settings, the preflight refuses before any agent runs. The command is fixed at the preflight and does not change during the run. **Why:** A command the agent chooses is the agent's report in another form, and that is the trust the epic removes. **Refuted alternative:** Keep the agent-named command but mark every guarantee `judged`. It keeps existing runs working. It lost because Nexus would still gate readiness on a suite the agent chose, which #1089's first criterion rules out.
- **D5 — Per-test outcomes come from a JUnit-style report at a fresh location (#1092).** For each run, Nexus makes a fresh, empty report location outside the checkout. Before running the test command, it sets the environment variable `NEXUS_TEST_REPORT` to a file path inside that location. The test command writes a standard JUnit-style report to that path. Nexus never rewrites the command string. Without a report, the exit status still gates the run, but no named test counts. Every guarantee is then marked `judged`, and the result and the verdict say why. The adopter documentation tells adopters how to wire their runner's report to `NEXUS_TEST_REPORT`. **Why:** The exit status alone cannot give per-test outcomes, which #1089's third criterion requires. Most test runners can already write a JUnit-style report to a path given in their configuration or an environment variable. A fresh location means a stale report can never pass for the current run, and it keeps the report out of the diff. An environment variable leaves the command exactly as the base branch declares it, which keeps G15 simple to state and check. **Refuted alternative:** Parse each runner's console output, which needs no wiring from the adopter; it lost because the output differs by runner and version, and a parsing miss would silently turn `tested` into `judged`. Or substitute a `{report}` placeholder into the command string, which needs no runner configuration; it lost because the command Nexus runs would then differ from the one the base branch declares, which makes "read from the base" harder to state.
- **D6 — The test-run result is a marked comment on the pull request (#1092).** The test-run result is a marked comment on the pull request. It is read under the same trusted-author rule as verdicts and answers. The newest trusted result for the exact head wins. During an implement run only the command itself posts one, and a result that appears during an agent stage stops the run, as a new answer line does today. **Why:** The pull request is the one surface shared by the implement checkout, the analyze worktree, later answer-recording runs and hand-built pull requests. **Refuted alternative:** A commit status or a check run on the head. The platform binds it to the commit. It lost because a commit status holds only a short description, too little for per-test outcomes, and a check run needs app credentials the command-line tool does not have.
- **D7 — The test check runs inside analyze, with a fresh-context reviewer (#1092).** The test check runs inside analyze as its first conformance step. The toolkit handles the mechanical cases: skipped, disabled, not run, failed, an ID deleted against the base, and an unknown tag. A fresh-context, read-only test-fit reviewer on analyze's model judges assertion-free, weakened and fitting tests, with one reason per guarantee. The check does not run when the suite failed. Its per-guarantee result, with the test files it read, is recorded in the verdict for the same head as the test-run result. An answer-recording run on an unchanged head reuses the check. When the head has moved, an answer-recording run uses only a test-run result for the new head: with none, every guarantee is marked `judged` and the verdict names `nexus test-run`; with one, the reviewer runs again only for guarantees whose named test files or suite configuration changed since the last verdict, and the rest are reused. The check covers only this epic's named tests. **Why:** A hand-built pull request has no implement run, so a check inside implement would need a second copy in analyze. The verdict is already the record bound to one head. The lead chose a fresh context over a required different model, because a different model is not always available. Keeping the exact-head binding on a moved head means a mark never claims a pass at a head where nothing ran. **Refuted alternative:** A separate reviewer stage inside implement that posts its own comment, which keeps the check apart from analyze; it lost because hand-built pull requests would need a second path, and the result would be a third artifact on the pull request. Or, on an answer-recording run, carry marks across a head the resolver deems unchanged, which saves a suite run; it lost because a mark would then claim a pass at a head where nothing ran.
- **D8 — A deleted or weakened named test, or an unknown tag, is a low finding (#1092).** Three cases are reported as a low finding: a named test deleted or weakened against the base; a change that weakens how the suite runs; and a test tagged with this epic's issue number and a guarantee ID the record does not carry, whether cut by a revision or never issued. The finding cites the guarantee, or the unknown tag, and states the reason. It never blocks. The test does not count. For a deleted or weakened test, the guarantee falls to `judged` unless another counting test exists. A test with an unknown tag counts for no guarantee. **Why:** The lead must be able to see the attack the epic describes. Blocking on it would be the close gating the epic excludes. A medium finding cannot be answered, and the fix loop treats medium as must-fix, so a legitimate rename would keep a run from finishing. A stale tag left silent would read as evidence to a human reading the test file. **Refuted alternative:** A medium finding, which the fix loop restores automatically; it lost because a medium finding cannot be answered, so a legitimate rename would block the run. Or ignore an unknown tag silently, which is cheaper; it lost because the stale tag then reads as evidence to a human reader of the test file.
- **D9 — The verdict computes each evidence mark from recorded data (#1092).** The verdict step sets each evidence mark by one rule for every run, retroactive included. A guarantee is `failing` when any named test failed at the analyzed head, reported as one critical departure that cites the guarantee and the failing test. It is `tested` when at least one counting test exists, and `judged` otherwise. The verdict shows the evidence mark and the code verdict (held, broken or unconfirmed) as two separate fields per guarantee. Analyze's code reading of each guarantee continues unchanged, and a test-backed guarantee the code reading finds broken stays a departure. **Why:** The model cannot claim `tested` without a recorded pass. The existing rule of one departure per broken guarantee keeps one fact under one ID. Calling the mark `failing` keeps it from colliding with the code verdict's "broken". Two separate fields let a reader see when a passing test and a code reading disagree. **Refuted alternative:** Skip the code reading for `tested` guarantees, which saves analyze time; it lost because a passing test that misses a break would hide it. Or keep the mark named `broken` and explain it in the layout, which is cheaper; it lost because the collision would stay in every machine block and in every reader's head.
- **D10 — Running the suite is a separate command; analyze never runs it (#1092).** Running the suite is `nexus test-run --pr <N> [--command <cmd>]`, which runs no model. It refuses unless the checkout is clean and at the pull request's head. It runs the declared test command and posts the test-run result. The implement run calls it before every analyze round. On a hand-built pull request the lead runs it from their own checkout before analyze. It reads the test command from the base branch's settings unless `--command` names one. Analyze never runs the suite. With no result for the head, analyze marks every guarantee `judged` and names `nexus test-run` in the verdict. The command is not named `verify`, because the epic's Out of Scope excludes a `nexus verify` command, which initiative #1081 reserves for the formal checker. **Why:** #1091's fourth criterion requires the same rule on hand-built pull requests. The lead's checkout has its dependencies installed, while analyze's worktree has none. A suite run there could fail named tests for environment reasons and report false broken guarantees. One command gives implement-built and hand-built pull requests the same result in the same form. Reading the test command from the base stops a pull request from rewriting the command it is tested with. The lead chose this at the clarification gate. **Refuted alternative:** Analyze runs the suite itself in its worktree when no result exists. Every pull request gets a result with no extra step. It lost because the worktree installs no dependencies, so environment failures would become false critical departures that block close, and analyze would stop being a reader of code.
- **D11 — Close records one evidence mark per guarantee (#1092).** Close writes one evidence line per guarantee of the record into the close record, in both the queue close record and the durable close comment on the epic. Each line gives the mark, `tested`, `judged` or `failing`, taken from the newest verdict that covered that guarantee. A guarantee that no marked verdict covered is recorded as `judged`. Close copies the marks, runs no model to do so, and never refuses on a mark. Distill reads the lines like any other close-record content. **Why:** The epic says the `judged` list decides whether #1081 is worth doing. Marks live only in each pull request's verdict, and nothing combines them per epic, so distill would never see them. The close record is the one per-epic artifact that distill already reads and that close already writes mechanically. It goes in both copies because the durable close comment is the single durable copy of a close's rationale. **Refuted alternative:** Keep marks per pull request and drop the #1081 claim from the epic. It needs no close change. It lost because the epic's stated purpose would be lost.
- **The epic-qualified tag form and its matcher live in `libs/portable-tools/src/guarantee-tags.ts`, and the implement prompt builds its example tags through the same function.** (a decision stub the verdict on sameera/nexus#1097 confirmed). **Why:** D1 says the implement instructions and the name matcher share one form, so one function writes it and one regex reads it. **Refuted alternative:** A matcher in `@nexus/epic-verdicts`, beside close; close only copies marks and never reads test names, so it needs no matcher.
- **The ready step compares the newest verdict's head with the head of the passing `nexus test-run` the command itself just ran and posted.** (a decision stub the verdict on sameera/nexus#1097 confirmed). **Why:** During an implement run only the command posts a result (G13), so its own run is the result the pull request carries. **Refuted alternative:** Re-read the newest trusted result comment before ready; it adds a read that can only return what the command posted.
- **`nexus test-check --out` writes the mechanical check, and `nexus verdict-items --test-check` reads that file and takes only the reviewer's `testFit` from the model's draft.** (a decision stub the verdict on sameera/nexus#1097 confirmed). **Why:** The recorded test data then never passes through the model, so a mark computed from it cannot be written by the model (G27). **Refuted alternative:** Let analyze copy the check into its draft; the model could then alter the passed and failing lists.
- **one helper matches the guarantee ID inside `departsFrom` with no letter or digit touching it (and no digit after), used on both the full-run and answer-run paths; an open departure on the answer path gains the failing-test citation once and goes critical.** (a decision stub the verdict on sameera/nexus#1097 confirmed). **Why:** a departure written as "G5 — text" must stay the one departure for G5 (G25), and G1 must not match G10. **Refuted alternative:** exact match on the trimmed text (missed any departure with a suffix).
- **`sourceTags` drops `git grep -o` and runs the shared tag matcher over each line's content.** (a decision stub the verdict on sameera/nexus#1097 confirmed). **Why:** with `-o` the edge check saw only the bare token, so `a1087:G3` counted. **Refuted alternative:** keep `-o` and widen the grep pattern with edge characters (duplicates the shared matcher's rule).
- **Supersedes "Close writes evidence lines only when some verdict carries a mark". Close writes one line per guarantee of a new-format record, `judged` when no marked verdict covered it, and no section for an old-format record, a body in neither format, or no record.** (a decision stub the verdict on sameera/nexus#1097 confirmed). **Why:** D11 states it, and its trade-off already accepts that "no marked verdict" reads as judged. **Refuted alternative:** omit the section when no verdict carries a mark.
- **Supersedes "Base-branch settings read from the committed file, repository layer only". `baseTestCommand` writes both base settings files into a temp dir and resolves `test-command` through `resolvePublishingKey`; the hub layer is empty there and repoSpecific filtering keeps G29. A failed fetch or invalid settings is a refusal.** (a decision stub the verdict on sameera/nexus#1097 confirmed). **Why:** the publishing-config-resolution page's invariant 1: one resolver decides keys. **Refuted alternative:** reading the file directly with `readDeliveryConfig` (repeats the file order and layer choice by hand).
- **The build stage compares test-run result rows before and after the stage (only when a PR is already known), failing at stage `implementation`; the build keeps its own watcher and abort path.** (a decision stub the verdict on sameera/nexus#1097 confirmed). **Why:** `guarded` needs `prNum`, which is set only after the build, and a PR can already be open during it. **Refuted alternative:** Route the build through `guarded`, which would drop the tick watcher.
- **`nexus test-check --since` reads the earlier verdict's check through the same reader the scoped ID step uses, and names a guarantee when a changed file is in the earlier or the new check's files for it, when its passing tests differ, or when it has a passing test and no non-null earlier fit. The field is `rejudgeGuarantees`. Refines the earlier `--since` stub, which used only the new check's files.** (a decision stub the verdict on sameera/nexus#1097 confirmed). **Why:** The prompt says to fit exactly this set and the ID step refuses a missing fit, so the set must cover every guarantee that has nothing to reuse. **Refuted alternative:** Parse the earlier verdict again inside test-check, or let the ID step accept a fit for any guarantee with no earlier fit; the first adds a second parser, the second weakens the refusal.
- **The scoped ID step refuses (`test-check-not-since`) a check with no `rejudgeGuarantees` on a moved scope. A run with no check and no earlier testCheck records `noResultCheck` over the record's guarantee IDs, with the head from the facts, else the check's, else a generic phrase, never the earlier verdict's.** (a decision stub the verdict on sameera/nexus#1097 confirmed). **Why:** Without the set, every earlier fit is reused onto changed tests; the scope file carries no current head to use instead. **Refuted alternative:** Add the current head to the scope file (a format change for one string); or silently treat a missing set as "judge everything".
- **`guaranteeIdOf` in judgments-block.ts is used by `markResults` and close's `guaranteeEvidence`. In the check, a report test whose file is not a head source-tag file counts its tag as run in every file.** (a decision stub the verdict on sameera/nexus#1097 confirmed). **Why:** A row "G3 — text" must match G3 and G30 must not; a runner that puts a describe name in the file field must not make every tagged file "not run". **Refuted alternative:** Keep the exact match; normalise report paths per runner.
- **Supersedes the earlier "reads as skipped" stub: `parseTestRunResult` reads anything but passed or skipped as failed. On an unchanged head with an earlier verdict that has no check, a given `--test-check` is recorded with no fit (that run takes no draft), and with none given no check is written; the no-result check is only for a moved head with a known head. A departure carries `beforeFailing: { severity }` (and drafts `beforeFailing: { breaksGuarantee }`), set when the failing note is merged in and restored when it clears.** (a decision stub the verdict on sameera/nexus#1097 confirmed). **Why:** A malformed outcome must not hide a failure; an unchanged head has nothing to claim a missing result about; the severity cannot be recovered from the summary text. **Refuted alternative:** Keep skipped; refuse an unchanged run for missing fits (unactionable, no draft is allowed); reset severity by a guess.
- **A (tag, file) is named not run only when the tag ran nowhere, or when the report names source paths and no test from that file is in the report at all. Refines the per-file rule in the 8b stub above.** (a decision stub the verdict on sameera/nexus#1097 confirmed). **Why:** Source tags come from grepping file text, so fixture data in a test body made a file that ran look dropped. **Refuted alternative:** Keep matching by test name per file; it falsely rejected files whose tests all ran.
- **The check records `failingSince[guarantee]`, the time of the earliest trusted test-run result for the head in which that guarantee has a failing named test. An accepted answer on a departure with a failing-test note applies only if posted after it; otherwise it is listed as not applied (`set-aside`, shown in words) and displayed as `supersededAnswer`. A lone `resultAt` from the earlier design is ignored, so such a check sets nothing aside. `FAILING_NOTE` reads only the two forms the toolkit writes.** (a decision stub the verdict on sameera/nexus#1097 confirmed). **Why:** A re-run that shows the same failure must not discard an acceptance given after the failure was first shown. **Refuted alternative:** The time of the newest result, which discards a later acceptance on every re-run.
- **`markResults` removes any mark from a guarantee row whose `about` has no leading G-ID.** (a decision stub the verdict on sameera/nexus#1097 confirmed). **Why:** Such a row has no named test, so "judged" claimed an evidence level nothing computed. **Refuted alternative:** Keep marking it `judged` (the earlier behaviour).

## Deviation Rationale

none

## Guarantee Evidence

- G1 — tested
- G2 — tested
- G3 — tested
- G4 — tested
- G5 — tested
- G6 — tested
- G7 — judged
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
- G18 — tested
- G19 — tested
- G20 — tested
- G21 — tested
- G22 — judged
- G34 — tested
- G35 — tested
- G23 — tested
- G24 — tested
- G25 — tested
- G26 — tested
- G27 — tested
- G36 — tested
- G28 — tested
- G29 — tested
- G30 — tested
- G31 — judged
- G32 — tested
- G33 — tested

## Waived Stories

none

## Deferred Scope

none
