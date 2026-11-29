## 2026-11-29 — The preflight writes the resolved epic through the resolver's own writer
- **Choice:** The implement command's resolve step writes epic.md with `writeMaterializedEpic`, the same writer and options (`singleRepo`) the `nexus epic-resolve` verb uses, and keeps the path in the epic facts.
- **Why:** D1 needs a file the sessions can read, and calling the same library keeps the file byte-identical to the verb's without starting a subprocess.
- **Refuted alternative:** Spawn `nexus epic-resolve` from the command; it resolves the epic a second time and parses JSON back for a path the command can compute.

## 2026-11-29 — Refuse in preflight when git does not ignore the resolved epic
- **Choice:** The preflight refuses, before the branch exists, when the resolved epic.md sits in the checkout and git does not ignore it, naming `.nexus/tmp/` as the fix.
- **Why:** The file is written before the clean-tree check, so without this the lead would see a misleading "uncommitted changes" refusal; the plan file and the HLD copy already refuse the same way (G21).
- **Refuted alternative:** Write the file after the clean check; the first session would then start with a dirty tree and the story check would read it as the agent's leftover.

## 2026-11-29 — The skill gate counts any mention of the skill's name, not only invocations
- **Choice:** `retired-skill-invocations.ts` fails on any line of a shipped component body, outside the skill's own folder, that names `nxs-epic-resolve` as a whole token, prose included.
- **Why:** D2 says every place that resolves an epic names the command "including prose mentions", and a prose mention sends a reader to the skill as surely as a slash invocation does.
- **Refuted alternative:** Extend the code-span invocation scanner in `component-invocations.ts`; it reads only code spans, so a prose mention would pass.

## 2026-11-29 — Each story session names tests for its own decisions' guarantees; the last covers the rest
- **Choice:** A story session writes named tests for the guarantees its delivered decisions carry, and the last story the run builds also covers every guarantee still without a named test, including preserved behaviour.
- **Why:** With one session per story, "every guarantee of the record" in each prompt would have every session test every guarantee, and leaving preserved behaviour to no one would leave it untested.
- **Refuted alternative:** Keep the epic-wide rule in every story prompt; each session would duplicate tests for guarantees other stories deliver.

## 2026-11-29 — A failed push or draft-PR call after a story stops the run instead of retrying
- **Choice:** After a story passes its check, a failed push or a failed attempt to open the draft pull request stops the run at once, naming the push or pull-request stage.
- **Why:** The retry-at-the-next-commit rule existed only because the branch watcher pushed while the session kept working; with the push between sessions there is no next commit to retry at before the next story starts, and G12 needs the commit published first.
- **Refuted alternative:** Retry the call a fixed number of times; it adds a timing policy the record does not ask for, and a re-run already resumes from the checked commit.

## 2026-11-29 — The story check also requires a clean working tree
- **Choice:** A story fails its check when the session left uncommitted changes, before the suite runs.
- **Why:** G10 needs the declared test command to exit 0 "at that commit"; a suite run over uncommitted edits tests code the pushed commit does not hold.
- **Refuted alternative:** Stash the edits, run the suite, restore them; the story's commit would still be missing work the session meant to include, and the next session would start on a dirty tree.

## 2026-11-29 — Rejected work, uncommitted edits included, goes under one ref per story
- **Choice:** On a failed check, a blocked session or a failed session, the command commits any leftover edits onto the local branch, points `refs/nexus/rejected/epic-<N>/story-<S>` at that tip, then resets the local branch to the last checked commit; a later rejection of the same story replaces the ref.
- **Why:** D7 asks for one named local reference the stop message can report; a ref outside `refs/heads` is never pushed by the run and never collides with the run branch, and committing the leftovers keeps them under the same name and leaves the tree clean for the re-run.
- **Refuted alternative:** A `git stash` entry for the leftovers beside a ref for the commits; two places to look, and stash indices shift.

## 2026-11-29 — Fix rounds fall back to the implementing model when no planning model resolves
- **Choice:** A fix round runs on the planning model, or on the implementing model when the harness resolves no planning model (only possible on Codex), the same fallback the planning session already uses.
- **Why:** D5 moves fix rounds to the planning model, and a Codex team that set only an implementing model would otherwise see its model silently dropped from fix rounds it ran on before.
- **Refuted alternative:** Pass no model to a Codex fix round with no planning model; it changes a Codex run's arguments without a setting asking for it.

## 2026-11-29 — The model report is printed once, in the preflight, one line per stage
- **Choice:** After the models are resolved and checked, the run prints one line each for story sessions, fix rounds, analyze and, on a retroactive run, the planning and as-built sessions, with the value and its layer (or the pass-through arguments).
- **Why:** G16 asks for each stage's model and the layer it came from; printing it before any session starts lets the lead stop a run on the wrong model at once.
- **Refuted alternative:** Print the model on each stage's `>>>` header; a story-per-session run would repeat the same line once per story.

## 2026-11-29 — The resolver's rationale moves to a maintainer page under its feature folder
- **Choice:** The skill's rationale moved to `docs/features/issue-sourced-planning/epic-resolver.md`, linked from that feature's README, before the skill was cut; the usage note carries no link to it.
- **Why:** The resolver is issue-sourced planning's shared base, and the shipped note runs in adopters' checkouts, where a path into the Nexus repository would not resolve.
- **Refuted alternative:** A page under `docs/system/`; that folder describes the stack, not one capability's design.

## 2026-11-29 — The skill scan lives in the existing invocation scanner, not its own module
- **Choice:** The resolver-skill mention scan moved into `component-invocations.ts` and rides the component-invocation gate in `parity.spec.ts`; it still reads every line, prose included, because the code-span scanner cannot see a prose mention.
- **Why:** D2 says the existing scan of what components invoke is extended; a separate module was a departure from that wording with no gain.
- **Refuted alternative:** Keep `retired-skill-invocations.ts` as its own module (the earlier stub's choice); it departed from D2.

## 2026-11-29 — No new preflight refusal for an un-ignored resolved epic; the dirty-tree refusal names it
- **Choice:** The earlier stub's separate refusal is gone. When the tree is dirty and git does not ignore the resolved epic, the existing uncommitted-changes refusal adds one sentence naming the file and `.nexus/tmp/`.
- **Why:** The record's Mechanism says the preflight keeps its order and its refusals; the hint keeps the lead from a misleading message without adding a refusal.
- **Refuted alternative:** The separate refusal (the earlier stub's choice); it changed the preflight's refusals.

## 2026-11-29 — A blocked or failed story session's work is set aside like a failed check's
- **Choice:** Any stop between a story session's end and its passing check (blocked, failed, an answer or result posted during it, a failed check) runs the same rejection: nothing pushed, local branch back to the last checked commit, work kept under the story's rejected ref.
- **Why:** G7 says a re-run starts sessions for every story with no checked commit; a blocked session that committed anyway would otherwise leave an unchecked claiming commit that the re-run counts as built.
- **Refuted alternative:** Rewind only on a failed check, as D7 names; a blocked session's stray commit would then survive into the re-run.

## 2026-11-29 — Re-reads of the issue graph during a run leave the preflight's resolved epic alone
- **Choice:** Only the preflight writes the resolved epic; the as-built stage's re-reads of the issue graph take facts without rewriting the file the sessions read.
- **Why:** D1's trade-off is that the run builds the epic as it stood at preflight; a rewrite after the as-built record would change what the fix rounds read mid-run.
- **Refuted alternative:** Rewrite the file on every resolve, as the verb does; it breaks that trade-off for retroactive runs.

## 2026-11-29 — The analyze session is told the resolved facts too
- **Choice:** Each analyze round's prompt carries the resolved-epic paragraph after its slash command.
- **Why:** G2 and #1100 AC2 say every session prompt states the resolved epic's location and the record number; D1's list of four session kinds does not exclude analyze.
- **Refuted alternative:** Leave analyze alone because D1 lists four kinds; it leaves G2 broken for the analyze rounds.

## 2026-11-29 — Analyze gets the facts but keeps its live resolve; the as-built re-read writes the file
- **Choice:** The analyze prompt states the resolved epic's location and record number without "do not resolve again", so analyze still runs its own `nexus epic-resolve` step; the re-read after the as-built record writes the resolved epic again, the early re-read does not.
- **Why:** Telling analyze not to resolve would make the conformance gate judge a stale copy, and after an as-built record a frozen file would say "no record" while every prompt names one; D1's trade-off is about story and fix sessions not re-resolving, not about the file disagreeing with the prompts.
- **Refuted alternative:** Freeze the file and forbid analyze to resolve (the earlier stubs' choice); it put a fact conflict inside one run.

## 2026-11-29 — The self-push check runs first, and any other closing reference fails the story check
- **Choice:** The remote tip is read right after a story session, before its blocked, failed or answer outcome is read; and a story commit that closes anything besides its own story, anywhere in its message and in any repository, fails the check.
- **Why:** A session that pushed and then ended blocked would otherwise leave unchecked work on the remote that a re-run counts as built (G7, G13); GitHub reads closing keywords anywhere in a commit message, so only one reference may close anything.
- **Refuted alternative:** Read the remote only after the other outcomes, and match only whole `Closes` lines in the issues repository (the first fix round); both left the gaps the review found.

## 2026-11-29 — The run keeps its own copy of the resolved epic, apart from epic.md
- **Choice:** The preflight writes the resolved epic to `.nexus/tmp/epic-<N>/implement-epic.md` with the resolver's writer, and every prompt names that file; analyze's own `nexus epic-resolve` step keeps writing `epic.md`. The implement copy carries the `issues_repo:` line, because the run resolves without `singleRepo` (this replaces the first stub's "same options").
- **Why:** Analyze's live resolve rewrote the shared `epic.md`, so fix rounds after it would read the live epic, the opposite of D1's trade-off; a separate copy keeps the build on the preflight's epic while analyze reads live.
- **Refuted alternative:** Forbid analyze to resolve; the conformance gate would then judge a stale epic.

## 2026-11-29 — A re-run checks every commit the remote does not hold before it builds on them
- **Choice:** In the preflight, after the switch to the run branch and before any agent, each commit between the remote tip (the fork point when the branch was never pushed) and the local tip gets the story check: no other closing reference, and the declared test command exits 0 with HEAD detached at that commit. They are then pushed, and the draft pull request opened, before the first story session. A failing story commit is set aside under its story's rejected ref (D7) and the run stops; a failing follow-up commit stops the run without moving the branch.
- **Why:** The record counts commits on the branch at resume as built, but D4 says no unchecked commit is published, and a run stopped during a story's suite leaves exactly such a commit only in the local copy (analyze DV1 on #1107).
- **Refuted alternative:** Set every local-only commit aside and rebuild its story; it throws away checked work after a failed push and a lead's hand-made commits, and departs from the record's resume rule.
