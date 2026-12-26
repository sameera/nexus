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

## 2026-12-25 — A stand-in stage never reaches the real grading model
- **Choice:** the grading call is a separate `graderQuery`; with a stand-in stage and no grading stand-in, the grade is recorded as missing.
- **Why:** specs file stories through stand-in stages, and the ordinary run makes no model call (G38).
- **Refuted alternative:** reuse the stage's `query` for grading, which replays the stand-in's journal writes.

## 2026-12-25 — A filed story is a successful create under the story label
- **Choice:** the grader resolves only the story label, not all four issue kinds.
- **Why:** each label lookup starts the toolkit, and only stories are graded.
- **Refuted alternative:** classify every create with `createdIssues`, at four lookups per trial.

## 2026-12-25 — A trial that ends as an error is still graded
- **Choice:** every trial that filed stories is graded, but only a pass or fail has a missing grade filled in on continue.
- **Why:** the grade never touches the verdict, and an error trial is run again anyway.
- **Refuted alternative:** grade only decided trials.

## 2026-12-25 — Draft snapshots are read straight from the planning folders
- **Choice:** the gate reads `.nexus/tmp/planning/*/epic.md` itself and stores the text in each gate entry of the journal.
- **Why:** asking the toolkit for the folders would start a process at every question.
- **Refuted alternative:** copy the drafts to snapshot files through `nexus planning-dir list`.

## 2026-12-25 — The right-size stop matches on a label pattern
- **Choice:** the gate matcher gained `labelPattern`; the stop needs `proceed` plus a split, stubs or full label.
- **Why:** the open-questions gate offers `proceed` too, and the split label varies with the number of goals.
- **Refuted alternative:** match the question text, which the stage words freshly each run.

## 2026-12-25 — A refused right-size question is claimed only after an earlier one
- **Choice:** `claimsRefusal` also receives the answered questions, and the right-size task claims a refusal only for a second question.
- **Why:** a first question with no proceed means the input was sized wrong, which must stay a gate failure.
- **Refuted alternative:** claim every refused right-size question.

## 2026-12-25 — End-state graders are listed apart from the others
- **Choice:** a task's `outcomeGraders` judge how the run ended, and their failures are marked as following from a refused question when one ended it.
- **Why:** the shared issue and run-folder graders would otherwise fail an approval trial on a second check (G13, G23).
- **Refuted alternative:** graders return nothing after a refusal, which drops reasons the record says to keep.

## 2026-12-25 — Seeded story titles and boundary lines match by containment
- **Choice:** a filed title or line matches when it contains the seeded text, ignoring case.
- **Why:** the stage may leave a label or a prefix on a line, which is not what the task judges.
- **Refuted alternative:** exact equality after stripping known labels.

## 2026-12-25 — A refused question in the clarification task is claimed by its wording
- **Choice:** a question after the approval is claimed only when it mentions the gate, a finding, severity or a clarification.
- **Why:** an unrelated extra question must stay a gate failure.
- **Refuted alternative:** claim every question after the approval.

## 2026-12-26 — A median needs all three counts
- **Choice:** when one trial's count is not available the median is "not available", and the range says how many trials it covers.
- **Why:** the record promises the middle value of three, and two values have none.
- **Refuted alternative:** take the median of the counts that are left.

## 2026-12-26 — Files read are compared over all three trials together
- **Choice:** a file counts as read when any trial of the task read it; if a trial has no list, the change is "not available".
- **Why:** one missing list would make its files look removed or added.
- **Refuted alternative:** compare trial by trial, which pairs trials that have nothing in common.

## 2026-12-26 — A trial cut short is recognised from its recorded failures
- **Choice:** a failure marked as a consequence, a time-limit, stage or seed failure, or no token count marks it.
- **Why:** a run made before this change can still be the baseline.
- **Refuted alternative:** record a flag in the trial runner.

## 2026-12-26 — Two rubric fingerprints also refuse the baseline
- **Choice:** the tool refuses runs whose grades name different rubric texts.
- **Why:** the record holds one fingerprint, and such grades cannot be compared (D7).
- **Refuted alternative:** store a list of fingerprints.

## 2026-12-26 — Shell reads follow a few common shapes, not the shell language
- **Choice:** the reader resolves literal assignments, `for` loops over words, `cd`, groups and pipelines, and a glob only when its loop echoes each file's name.
- **Why:** 16 of the 24 kept Sonnet 5.6 trials printed a file through a variable, a loop or a glob, and the list missed or misnamed it (G16).
- **Refuted alternative:** a shell parser library, which reads more commands but still cannot know a value the transcript does not show.

## 2026-12-26 — An uncertain file is listed and marked, not dropped
- **Choice:** an entry carries `uncertain`: `unresolved` when its name still holds a variable or a glob, `unconfirmed` when its error text was discarded.
- **Why:** dropping it hides a read, and listing it as certain names a file that may not exist.
- **Refuted alternative:** check the scratch repository for the file, which has changed by the time the trial ends.

## 2026-12-26 — The run folder is named by its order of first reading
- **Choice:** its name becomes `<run>`, and a second folder in the same trial becomes `<run-2>`.
- **Why:** the stage picks the folder's name, so one file had two names in two trials of one task (G17).
- **Refuted alternative:** one placeholder for every run folder, which would merge two different drafts into one entry.
