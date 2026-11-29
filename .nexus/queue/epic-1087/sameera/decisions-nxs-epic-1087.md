## 2026-11-28 — One tag matcher module shared by implement, test-run and analyze
- **Choice:** The epic-qualified tag form and its matcher live in `libs/portable-tools/src/guarantee-tags.ts`, and the implement prompt builds its example tags through the same function.
- **Why:** D1 says the implement instructions and the name matcher share one form, so one function writes it and one regex reads it.
- **Refuted alternative:** A matcher in `@nexus/epic-verdicts`, beside close; close only copies marks and never reads test names, so it needs no matcher.

## 2026-11-28 — Base-branch settings read from the committed file, repository layer only
- **Choice:** `nexus test-run` reads `test-command` by `git show origin/<base>:.nexus/config/settings.yml` into a scratch folder and parses it with the one settings reader, without the hub layer.
- **Why:** G15 forbids the head's settings, and `test-command` is repository-specific, so the hub layer never carries it (G29).
- **Refuted alternative:** Check out the base in a worktree and run the full resolver there; heavier, and it would read the same single file.

## 2026-11-28 — Implement records the passing head from its own test run
- **Choice:** The ready step compares the newest verdict's head with the head of the passing `nexus test-run` the command itself just ran and posted.
- **Why:** During an implement run only the command posts a result (G13), so its own run is the result the pull request carries.
- **Refuted alternative:** Re-read the newest trusted result comment before ready; it adds a read that can only return what the command posted.

## 2026-11-28 — The ID step merges the mechanical check file with the reviewer's fits
- **Choice:** `nexus test-check --out` writes the mechanical check, and `nexus verdict-items --test-check` reads that file and takes only the reviewer's `testFit` from the model's draft.
- **Why:** The recorded test data then never passes through the model, so a mark computed from it cannot be written by the model (G27).
- **Refuted alternative:** Let analyze copy the check into its draft; the model could then alter the passed and failing lists.

## 2026-11-28 — Suite-configuration changes re-judge every guarantee on a moved head
- **Choice:** On a moved head, a changed runner config, package manifest or CI workflow file re-judges every guarantee; otherwise only guarantees whose named test files changed.
- **Why:** G35 re-judges guarantees whose suite configuration changed, and a suite-wide file touches all of them.
- **Refuted alternative:** Ask the reviewer which files count before deciding the re-judge set; that spends a review on every answer run.

## 2026-11-28 — Close writes evidence lines only when some verdict carries a mark
- **Choice:** Close adds the Guarantee Evidence section when at least one of the epic's verdicts carries a mark; otherwise the close record is unchanged.
- **Why:** An epic analyzed before this release has no marks at all, and a list of all-`judged` lines would claim a test check that never ran.
- **Refuted alternative:** Always write one line per guarantee; it changes every older epic's record and its distill input.

## 2026-11-29 — Departure-to-guarantee match is an edge-bounded ID token
- **Choice:** one helper matches the guarantee ID inside `departsFrom` with no letter or digit touching it (and no digit after), used on both the full-run and answer-run paths; an open departure on the answer path gains the failing-test citation once and goes critical.
- **Why:** a departure written as "G5 — text" must stay the one departure for G5 (G25), and G1 must not match G10.
- **Refuted alternative:** exact match on the trimmed text (missed any departure with a suffix).

## 2026-11-29 — Source tags read from whole grep lines
- **Choice:** `sourceTags` drops `git grep -o` and runs the shared tag matcher over each line's content.
- **Why:** with `-o` the edge check saw only the bare token, so `a1087:G3` counted.
- **Refuted alternative:** keep `-o` and widen the grep pattern with edge characters (duplicates the shared matcher's rule).

## 2026-11-29 — The check file carries the re-judge set; the scoped ID step reuses the rest
- **Choice:** `nexus test-check --since <earlier-head>` writes `rejudge`, computed from the current check's own test files and the plain diff between the two heads (every guarantee when the diff fails); the scoped ID step sets `reuse` to the earlier guarantees minus `rejudge` and the draft's fits. Implements the earlier "Suite-configuration changes" choice in code.
- **Why:** the toolkit then decides the set (G35), and the new refusal forces a fresh fit for each re-judged guarantee with a passing test.
- **Refuted alternative:** read the earlier verdict inside `test-check` to use its recorded files (needs the issues repository and a second gh read for the same set, since a guarantee's file only counts when its tag is at the head).

## 2026-11-29 — Close writes one evidence line per guarantee of a new-format record
- **Choice:** Supersedes "Close writes evidence lines only when some verdict carries a mark". Close writes one line per guarantee of a new-format record, `judged` when no marked verdict covered it, and no section for an old-format record, a body in neither format, or no record.
- **Why:** D11 states it, and its trade-off already accepts that "no marked verdict" reads as judged.
- **Refuted alternative:** omit the section when no verdict carries a mark.

## 2026-11-29 — Base settings resolved through the one publishing resolver
- **Choice:** Supersedes "Base-branch settings read from the committed file, repository layer only". `baseTestCommand` writes both base settings files into a temp dir and resolves `test-command` through `resolvePublishingKey`; the hub layer is empty there and repoSpecific filtering keeps G29. A failed fetch or invalid settings is a refusal.
- **Why:** the publishing-config-resolution page's invariant 1: one resolver decides keys.
- **Refuted alternative:** reading the file directly with `readDeliveryConfig` (repeats the file order and layer choice by hand).

## 2026-11-29 — Build stage checks results beside the D7 answer check, not through `guarded`
- **Choice:** The build stage compares test-run result rows before and after the stage (only when a PR is already known), failing at stage `implementation`; the build keeps its own watcher and abort path.
- **Why:** `guarded` needs `prNum`, which is set only after the build, and a PR can already be open during it.
- **Refuted alternative:** Route the build through `guarded`, which would drop the tick watcher.

## 2026-11-29 — The re-judge set is every guarantee without a reusable fit, plus changed files from both checks
- **Choice:** `nexus test-check --since` reads the earlier verdict's check through the same reader the scoped ID step uses, and names a guarantee when a changed file is in the earlier or the new check's files for it, when its passing tests differ, or when it has a passing test and no non-null earlier fit. The field is `rejudgeGuarantees`. Refines the earlier `--since` stub, which used only the new check's files.
- **Why:** The prompt says to fit exactly this set and the ID step refuses a missing fit, so the set must cover every guarantee that has nothing to reuse.
- **Refuted alternative:** Parse the earlier verdict again inside test-check, or let the ID step accept a fit for any guarantee with no earlier fit; the first adds a second parser, the second weakens the refusal.

## 2026-11-29 — An unrecognised recorded outcome reads as skipped; a result comment is read under the verdict rule
- **Choice:** `parseTestRunResult` reads an outcome that is not exactly passed or failed as skipped (rejected, counts nothing), and `newestTrustedResult` and `isTrustedResult` use `maintainerAuthored` from pr-acceptance (an unstated association is accepted); the local trusted set is gone.
- **Why:** Other malformed per-test fields are read leniently while the whole result stays readable, and D6 says results are read under the verdict rule.
- **Refuted alternative:** Refuse the whole result as malformed (drops sound tests for one odd value); keep a stricter local set (departs from D6).

## 2026-11-29 — A moved-head check without --since is refused; the no-result head comes from facts or the check
- **Choice:** The scoped ID step refuses (`test-check-not-since`) a check with no `rejudgeGuarantees` on a moved scope. A run with no check and no earlier testCheck records `noResultCheck` over the record's guarantee IDs, with the head from the facts, else the check's, else a generic phrase, never the earlier verdict's.
- **Why:** Without the set, every earlier fit is reused onto changed tests; the scope file carries no current head to use instead.
- **Refuted alternative:** Add the current head to the scope file (a format change for one string); or silently treat a missing set as "judge everything".

## 2026-11-29 — A stale failing note is removed on an answer run, and severity is kept
- **Choice:** When a check with a result shows a guarantee no longer failing, a departure whose whole summary is the check's own form is marked not found, and for another departure the trailing failing note is cut off. Its severity stays as it is. No result for the head changes nothing.
- **Why:** The summary text is all that records which form it was; the severity the code reading set cannot be recovered once the note raised it.
- **Refuted alternative:** Also reset severity to a guess; or delete the departure (loses its ID and answer).

## 2026-11-29 — The guarantee ID is the row's leading token, in one helper; per-file "not run" only for source-path report files
- **Choice:** `guaranteeIdOf` in judgments-block.ts is used by `markResults` and close's `guaranteeEvidence`. In the check, a report test whose file is not a head source-tag file counts its tag as run in every file.
- **Why:** A row "G3 — text" must match G3 and G30 must not; a runner that puts a describe name in the file field must not make every tagged file "not run".
- **Refuted alternative:** Keep the exact match; normalise report paths per runner.

## 2026-11-29 — An unrecognised outcome reads as failed; a no-check unchanged head records the given check without fits; severity before a failing note is carried on the departure
- **Choice:** Supersedes the earlier "reads as skipped" stub: `parseTestRunResult` reads anything but passed or skipped as failed. On an unchanged head with an earlier verdict that has no check, a given `--test-check` is recorded with no fit (that run takes no draft), and with none given no check is written; the no-result check is only for a moved head with a known head. A departure carries `beforeFailing: { severity }` (and drafts `beforeFailing: { breaksGuarantee }`), set when the failing note is merged in and restored when it clears.
- **Why:** A malformed outcome must not hide a failure; an unchanged head has nothing to claim a missing result about; the severity cannot be recovered from the summary text.
- **Refuted alternative:** Keep skipped; refuse an unchanged run for missing fits (unactionable, no draft is allowed); reset severity by a guess.

## 2026-11-29 — A tag in a test body is not a dropped file; "not run" per file needs the file absent from the report
- **Choice:** A (tag, file) is named not run only when the tag ran nowhere, or when the report names source paths and no test from that file is in the report at all. Refines the per-file rule in the 8b stub above.
- **Why:** Source tags come from grepping file text, so fixture data in a test body made a file that ran look dropped.
- **Refuted alternative:** Keep matching by test name per file; it falsely rejected files whose tests all ran.

## 2026-11-29 — An acceptance is set aside by time against the test-run result (supersedes "set aside, not deleted")
- **Choice:** The test check records `resultAt`, the time the test-run result was posted. On a departure carrying a failing-test note, an accepted answer posted before `resultAt` does not apply; `applyAnswers` lists it as unapplied with reason `set-aside` and shows it as `supersededAnswer` (display only, rebuilt each run). An acceptance after it applies. No state is carried: when the note goes, the acceptance applies again. A check without `resultAt` sets nothing aside.
- **Why:** Whether an earlier verdict happened to record the acceptance is an accident of run order; the comment times are the fact.
- **Refuted alternative:** Moving the stored answer aside when the note is merged, which missed an acceptance no verdict had recorded yet and wrongly set aside one posted after the failure.

## 2026-11-29 — A concept-invariant row carries no evidence mark
- **Choice:** `markResults` removes any mark from a guarantee row whose `about` has no leading G-ID.
- **Why:** Such a row has no named test, so "judged" claimed an evidence level nothing computed.
- **Refuted alternative:** Keep marking it `judged` (the earlier behaviour).
