## 2026-12-20 — Harness lives in its own library, libs/eval-harness
- **Choice:** New workspace library with its own ordinary config and a separate `vitest.eval.config.mts` for trial files.
- **Why:** The root project list matches only `libs/*/vitest.config.mts`, so a differently named config keeps trial files out of the ordinary run.
- **Refuted alternative:** Trial files inside portable-tools gated by an environment variable.

## 2026-12-20 — Agent SDK loaded by dynamic import inside the default query
- **Choice:** `sdk-query.ts` imports the SDK only when a trial runs; the runner takes the query function as an option.
- **Why:** The ordinary run can then exercise the runner with a fake query: zero model calls, no SDK load.
- **Refuted alternative:** Static import of the SDK in the runner.

## 2026-12-20 — Placeholder fake gh until #1289
- **Choice:** The trial's first-on-path `gh` exits 1 naming the call; recording and canned answers wait for #1289.
- **Why:** Keeps a real `gh` unreachable now without building #1289's behaviour in this story.
- **Refuted alternative:** Leave the path without a fake until #1289.

## 2026-12-20 — Gate script is a field of the task, answered by one gate per trial
- **Choice:** `TrialTask.gate` carries the script; the runner builds one gate per trial that writes to the trial journal and reports unconsumed stops after the run.
- **Why:** Keeps each trial's script state separate and puts the result reasons beside the other verdict reasons.
- **Refuted alternative:** A caller-supplied `onQuestion` option, which left matching, journaling and the unconsumed check to each caller.

## 2026-12-20 — Fake gh runs the checkout's TypeScript through tsx, config in a file beside it
- **Choice:** `gh` on the trial path is a shell stub that runs `fake-gh-main.ts` via the checkout's tsx with a JSON config file (journal, sequence state, routes) written next to it.
- **Why:** One implementation shared by the trial and the ordinary-run specs; the allowlisted environment has no variable to carry the config.
- **Refuted alternative:** A self-contained generated JS program, which would duplicate the answering logic.

## 2026-12-20 — A route whose canned sequence ran out no longer matches
- **Choice:** Sequence routes advance one result per matching call; once exhausted the call falls through and, with no other route, is unmatched.
- **Why:** An extra create must fail loudly rather than repeat the last number.
- **Refuted alternative:** Repeat the last result.

## 2026-12-20 — First task's canned table uses one create sequence and pattern reads
- **Choice:** One `issue create` sequence (101..108) for the epic then each story, and regex routes for the per-issue reads and edits.
- **Why:** The story count of an S or M draft is not fixed, and numbers by position keep every later call tied to its create.
- **Refuted alternative:** Separate epic and story routes with fixed numbers, which fail the trial when the draft has a different story count.

## 2026-12-20 — The first task's trials live in a `.eval.ts` file; the ordinary run drives the same task with a stand-in stage
- **Choice:** `first-task.eval.ts` holds the paid pass and negative-control trials; `first-task.spec.ts` runs the same tasks through the runner with a fake query that files through the trial's `gh`.
- **Why:** The graders and the verdicts are proven on every ordinary run without a model; the paid trial proves only the stage.
- **Refuted alternative:** Prove the graders only through the paid trial.

## 2026-12-20 — The epic's address read gets one canned route per canned number
- **Choice:** The first task's table answers `issue view <n> --json url` with one route per canned number, each giving that issue's own address.
- **Why:** The fake gh answers from a fixed table with no templating, and a per-number route keeps the README link tied to the issue actually filed.
- **Refuted alternative:** Teach the fake gh to echo the matched number into its answer.
