## 2026-12-24 — Failure reasons stay strings, with the check name as prefix
- **Choice:** `reasons` stays a list of strings and a `failures` list beside it carries the check and the consequence mark; a grader names its check by the text before its first colon.
- **Why:** every existing grader already writes that prefix, so the grader type did not change.
- **Refuted alternative:** graders return structured objects, which names the check by type but rewrites every grader and its specs.

## 2026-12-24 — A run with no result message is now an error
- **Choice:** two specs from #1281 that expected "fail" for such a run now expect "error".
- **Why:** the record's ending table lists it as an outside cause (G5).
- **Refuted alternative:** keep "fail" when the stream closes normally and use "error" only when it throws.

## 2026-12-24 — An API error counts only when it is how the run ended
- **Choice:** the cause is read from the last response of the stage's own conversation, or the unsuccessful result's status.
- **Why:** an error the run retried past, or one inside an agent, did not end the trial (G6).
- **Refuted alternative:** any API error anywhere in the transcript makes the trial an error.

## 2026-12-24 — The suite record is one JSON file replaced whole after each trial
- **Choice:** `run.json` is rewritten and renamed into place, holding every entry.
- **Why:** a crash leaves the previous complete record, with no partial line to repair.
- **Refuted alternative:** an append-only JSON-lines file.

## 2026-12-24 — Single target trials run from a new eval file
- **Choice:** `target.eval.ts` makes one test per target task, selected with `-t`.
- **Why:** the record keeps single trials under the eval command (D1, G30).
- **Refuted alternative:** a `--task` option on the suite command.
