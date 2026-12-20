---
title: "Unattended Epic Implementation"
aliases: ["nexus implement", "implement command", "implement-epic command", "nexus implement-epic", "unattended implementation", "implement an epic unattended"]
touches: ["implement-run-branch", "nexus-pipeline", "scope-claim", "publishing-config-resolution", "implement-fix-loop", "hld-build-input", "retroactive-implementation", "harness-model-selection", "guarantee-evidence", "implement-story-check", "implement-suite-retry", "test-run-command", "named-test-tag"]
last_updated_by: "#1272"
status: active
verification: verified
---

# Unattended Epic Implementation

An optional command implements an approved epic with no one watching. It builds each story in its own commit, opens a draft pull request, and repeats analyze and fix rounds until no Critical or High item is open. It then marks the pull request ready. The lead chooses to run it. No pipeline stage runs it or writes code.

## How It Works

Before any agent runs, the command resolves the epic and refuses unless the decision record is approved, or the lead passed the retroactive option and the epic has no record at all, unless the working tree is clean, and unless a test command is named on the invocation or declared in the settings; the implementation agent never chooses one. It then takes up the run branch. Every session prompt gives the resolved epic's location and record number, so no session resolves the epic. When the record's newest trusted HLD comment is current, the command refuses unless the page it links can be read, unless the lead chose to build from the record alone. The command starts one fresh session per remaining story, in blocked-by order, on the implementing model. After each session it checks that story's commit, including a passing run of the declared test command, pushes it, and opens the draft pull request at the first one, before the next story starts. A blocked session stops the run before the next story. The status section lists built and pending stories, and names every flaky test a retry excused. When no story remains, no story session starts. Before every analyze round the command runs the declared test command at the head commit under the suite retry rule, and marks the pull request ready only when a passing run exists for the newest verdict's head.

## Key Invariants

1. Every refusal that can be decided from the issue graph and the checkout comes before any agent runs. This includes diverged branch copies, a merge commit on the run branch, a branch not made on top of the base, and earlier commits that break the story commit check.
2. Claude stages default to auto permission mode. The command refuses when auto mode is unavailable and never widens the mode silently.
3. Claude Code and Codex runs build the same stories in the same order and stop on the same outcomes.

## Integration Points

- [nexus-pipeline](nexus-pipeline.md) — the one exception to implementation staying with engineers. No stage calls this command.
- [scope-claim](scope-claim.md) — the grammar the draft pull request body uses to claim each story.
- [publishing-config-resolution](publishing-config-resolution.md) — resolves the test command, the issues repository, and the planning and implementing models of the run's harness.
- [implement-fix-loop](implement-fix-loop.md) — the analyze and fix rounds that run on the draft pull request this command opens.
- [hld-build-input](hld-build-input.md) — decides in the preflight whether the implementation agent builds from a high-level design page.
- [implement-run-branch](implement-run-branch.md) — the branch named for the epic: created, resumed or brought up to date, and each story commit checked before its push.
- [retroactive-implementation](retroactive-implementation.md) — the option that builds an epic with no decision record and files an as-built record before review.
- [harness-model-selection](harness-model-selection.md) — the planning and implementing models the preflight resolves and checks before any agent runs.
- [guarantee-evidence](guarantee-evidence.md) — the named test the build writes for each guarantee the record does not mark as UI, I/O or timing behaviour, and the suite run before every analyze round.
- [implement-story-check](implement-story-check.md) — the check each story commit passes before this command pushes it.
- [implement-suite-retry](implement-suite-retry.md) — the retry rule at the four points where this command runs the suite, and the flaky line in the status section.
- [test-run-command](test-run-command.md) — produces the result this command posts before every analyze round.
- [named-test-tag](named-test-tag.md) — which guarantees get a named test, and where a Go test carries its tag.

## Decision Log

### 2026-10-31 — #928 — Implementation becomes an optional verb that loops on the published verdict

The unattended flow became a verb of the shipped command-line tool, replacing two repository-only scripts, so an adopter can run it and it calls the one verdict reader and the one answer reader. The loop reads the published verdict on the pull request every round, fixes only Critical, High and Medium items, and stops instead of editing when a fix would contradict the record or is architectural. Refuted alternative: ship the existing shell script inside the package behind a thin verb. It matches verdict text with its own trust filter, which is a second copy of the reader close uses and can drift from it. The same change reverses the reasoning of the pipeline's decision 0001, which kept the code-generation step outside Nexus. The exception is limited to this command, which no stage calls.

### 2026-11-03 — #970 — An optional high-level design page lets the lead preview the build before the agent starts

A lead may now render an approved epic's design as a high-level design page before running this command. The page shows how the design will be built, in diagrams and prose derived from the decision record. The lead reads it, fine-tunes the design, and only then starts the unattended run. The step is optional, and this command does not require it.

### 2026-11-04 — #979 — The command is named implement, with no alias for the old name

The verb was called implement-epic, which repeated what its argument already says. It is now called implement and takes the same arguments with the same behaviour. A call to the old name gets an unknown-command error. The page keeps both names as aliases so a search for either finds it. The hidden status markers in pull request bodies keep the old name, so pull requests opened by earlier runs still match. Refuted alternative: keep the old verb as an alias for the new one. The pull request declines an alias outright, and a second name for one command would leave two spellings in every document that names it.

### 2026-11-05 — #971 — Preflight refuses an unreadable current HLD page; the fix loop moves to its own page

When the record's newest trusted HLD comment is current, the preflight now also refuses unless the page it links can be read, unless the lead chose to build from the record alone. The stop comes before the branch exists, because the command refuses to run when its branch already exists, and a stop after that would block the very re-run that answers it. Refuted alternative: continue from the record alone with a warning, as for a stale page. It needs no new option, but the lead approved a current design, and building without it silently is the outcome the epic rejects. The page went over its word cap with this change, so the analyze and fix rounds, their four loop invariants and the ready rule moved to the implement-fix-loop page. The links to pr-verdict-answers and published-verdict-selection moved with them, and the "implement-epic fix loop" alias now finds that page. How the new page is chosen, checked and read is on the hld-build-input page.

### 2026-11-22 — #991 — A re-run continues an interrupted run from the branch and the pull request

The command no longer refuses when the run branch exists. A re-run continues on it from any clone and builds only the stories that have no commit yet. The commits on the branch are the record of progress, so no progress file is written. Each story commit is pushed while the build stage runs, so finished work is never held on one machine. The local and remote copies are brought together before any agent stage, and a diverged pair stops the run, because settling it would rewrite one side. "Made on top of the base" means a shared fork point with the remote base and no merge commit after it. That keeps stubs committed to the base after the run started from passing as written before the run. Refuted alternative: treat the local branch as the only truth and push with force-with-lease. It needs no step to bring the copies together, but a stale clone would overwrite stories another machine already published. Refuted alternative: one build stage per story, with check and push after each. It needs no watcher, but every story's session would read the record, the design page and the epic again and lose the context of the dependent chain. The story commit made in the agent's last few seconds is pushed right after the stage ends, a departure the lead accepted.

### 2026-11-22 — #1041 — Build without a record when the lead passes the retroactive option

The preflight's record refusal now holds wherever a record exists and whenever the retroactive option is absent. With the option and no record at all, the run builds without one, plans first, and files an as-built record before review. The command also resolves a planning and an implementing model for its harness and refuses an unsafe value before any agent runs. The record refusal was narrowed, not removed, so a run without the option starts, refuses and builds as before. Refuted alternative: let the option override an open record too. A lead stuck on an unapproved record would find that convenient. It lost because it turns approving the record into ignoring it. The change took the page's own content over its word cap, so the run branch moved to implement-run-branch: how the branch is created, resumed and brought up to date, which stories count as built, and the push rules. A task that changes the preflight or the agent's instructions does not need the branch rules, and a task that changes resuming or pushing does not need the preflight.

### 2026-11-29 — #1087 — Nexus runs the suite itself, and a test command is required

The command trusted the agent's report that the tests passed, and when every story was already built it said it had not run the suite. Now Nexus runs the declared test command itself at the head before every analyze round, including in a run that built nothing, because every fix round moves the head and analyze needs a result for the head it judges. A failing suite stops the run and leaves the pull request a draft. The agent no longer finds and names a test command: a command the agent chooses is the agent's report in another form. With none declared, the preflight refuses before any agent runs, and the command is fixed there for the whole run. This entry also records the new link to guarantee-evidence. Refuted alternative: run the suite once, before marking the pull request ready. It costs one run instead of one per round, but every earlier verdict would be judged with no result for its head.

### 2026-11-29 — #1099 — One fresh session per story, given the resolved epic as facts

The command now runs the build as a sequence of story sessions, one per missing story, in blocked-by order. Each prompt names only that story and the committed stories it waits on, so each story is written from a context that holds only that story. The command, not a prompt, controls the order and the stop, and it checks each story before the next one starts. The single build session and its background watcher are gone. Every session also receives the resolved epic's location and the record number from the preflight, because the agent resolving the epic again cost the most expensive model's tokens and loaded the resolver skill into a long session. The run therefore builds the epic as it stood at preflight. This reverses the #991 reasoning that kept one build session to hold the dependent chain's context; a later story now sees earlier stories only through the branch. Refuted alternative: keep one session and reset its context between stories. It lost because neither harness offers a reset the command can enforce, and the command could not check a story before the next one starts.

### 2026-12-04 — #1124 — A Claude Code goal holds only the finish condition, and the rest is read from a file

Claude Code refuses a goal condition over 4,000 characters. The command sent a story's whole prompt as the condition, so a run could stop at its first story. On Claude Code the goal now holds only the finish condition, the ways the session may stop and the turn cap. The session reads its other instructions from a file that git ignores, beside the resolved epic. Codex still gets its whole text inline. The goal names every allowed way to stop, because the goal check sees only the condition and the conversation, and a blocked or escalated session must be able to meet the condition. A session that ran no turn is now reported as failed with the harness's reason, in the distill command too. Before, this command said only that the session made no commit. Refuted alternative: pass the instructions as an appended system prompt. It lost because a lead can pass that option too, and the two could conflict.

### 2026-12-11 — #1151 — The run ends at analyze's gate, and the preflight tests the base commit

On epic #263 in another repository the command took three runs and eight agent sessions and did not finish. Each run found its blocker late and paid a full story or round to find it. The command now marks the pull request ready once no Critical or High item is open, which is the condition analyze's own headline calls clear to merge. Medium items stay on the verdict for the lead. The preflight also runs the declared test command at the commit the run branch starts from, so a suite that already fails on untouched code costs no story. This page had no room under its word cap for that refusal, so the implement-run-branch page states it. Refuted alternative: run the test command only after each story. It costs no extra suite run. It lost because the failure is then found only after a full story build that is thrown away. Every run now pays for one more suite run. The loop's new rules are on the implement-fix-loop page, the fix round's on the implement-fix-round page, and the base test and the kept commit on the implement-run-branch page.

### 2026-12-19 — #1257 — A failing suite is run again, and the status section names each excused flaky test

A test that failed once and passed the next time stopped the run, and a person had to start it again. The command now runs a failing suite again at the same commit, at most twice, at all four points where it runs the suite. After three failures it stops with one of three endings: a real failure naming the tests that failed every time, an unstable environment naming each attempt's failures, or a real failure because an attempt named no failing test. Two failures are the same test only when the name and the file both match, because one name can exist in two files. This narrows the #1087 entry on this page, which says a failing suite stops the run. Nobody watches the output of an unattended run, so one line of the pull request's status section names every flaky test a retry excused, with its suite point and commit. Every later rewrite of the section keeps that line, and a re-run adds to it. Refuted alternative: stop the run when a flaky test is one that a guarantee names, so that the test never earns a tested mark. It lost because it would stop the run before an analyze round, where the epic lets a flaky test pass. The record's rewrite took this page over its word cap, so the retry detail moved to the new implement-suite-retry page, which states it for all four suite points. The story check is on the new implement-story-check page. This entry also records the new links to implement-story-check, implement-suite-retry and test-run-command.

### 2026-12-20 — #1272 — No named test for a guarantee marked as UI, I/O or timing behaviour

The rule of one named test per guarantee grew slow and flaky UI tests on sameera/raiden. The story session, the last story's sweep and the fix round are now not told to write a named test for a guarantee whose record marks it as UI, I/O or timing behaviour. Every other guarantee still gets one, and both harnesses get the same text. A story session writing Go tests is told to put the tag in a subtest name, never only in a comment. These rules sit on the new named-test-tag page, linked from this one. Refuted alternative: let each story session decide which guarantees to name. It needs no record change, but the lead could not see or approve the choice.
