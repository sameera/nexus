## 2026-12-11 — Scoped mode follows any trusted verdict with judgments
- **Choice:** The command reads the newest trusted verdict once before the first analyze round and passes `--resolve` whenever a verdict with judgments is on the pull request, which also replaces the separate "after posted answers" flag.
- **Why:** Mechanism step 4 states one rule (scoped when a trusted verdict exists), and a verdict without judgments would make the scoped run stop with nothing to carry.
- **Refuted alternative:** Pass `--resolve` only after a fix round and on a re-run, keeping the answers flag as a second path.

## 2026-12-11 — The push after an escalation runs no test run
- **Choice:** After a fix round with escalations and new commits, the command runs today's post-fix checks (session exit status, checkout on the run branch), pushes, and stops; it runs neither the head wait nor `nexus test-run` for that head.
- **Why:** The record's D4 and mechanism step 7 name only "the post-fix checks it runs today" and the push, and the head wait (D6) is tied to a test run that follows the push.
- **Refuted alternative:** Run the test run on the pushed head before stopping, so the stop names a tested head.

## 2026-12-11 — A report file and a changed path match by path suffix
- **Choice:** A failing test "belongs to" a changed file when the report's file and the changed path are equal or one ends with the other on a folder boundary; any such match counts the failure as touched.
- **Why:** A runner in a subproject reports paths relative to that subproject, and a loose match errs toward rejecting the story as today, never toward keeping a commit that broke its own tests.
- **Refuted alternative:** Exact path equality, which would keep a commit whose own test failed whenever the runner reports a subproject-relative path.

## 2026-12-11 — The base test leaves nothing behind and refuses on a dirty checkout
- **Choice:** The base test detaches at the base commit, runs the suite, refuses when the suite leaves changes, and always switches back to the run branch, the way the resume check treats an unpublished commit.
- **Why:** G14 needs the checkout clean and on the run branch afterwards, and the first story session must start on a clean tree for its story check.
- **Refuted alternative:** Run the suite on the run branch itself without detaching, which for a re-run would test the branch tip, not the base commit.

## 2026-12-11 — Head wait of 3 minutes, polled every 5 seconds, before each test run
- **Choice:** The head wait runs right before each `nexus test-run`, against the commit the command last pushed, with a 180-second timeout and a 5-second poll; a failed head read counts as "not yet" and is named if the timeout ends.
- **Why:** The epic's assumption caps the timeout at a few minutes, and every test run in the loop follows a push, so one wait at the test run covers the push before review and every push after a fix round.
- **Refuted alternative:** Wait right after each push call, including story pushes that no test run follows, which adds waits the record does not ask for.

## 2026-12-11 — A report's file counts only when it is a source-file path
- **Choice:** A failing test's file is read from the testcase's `file` attribute, then `classname`, and counts as a file only when it has no whitespace and its last segment ends in a known source-file extension (ts, py, go, java and the like); anything else is filed under no file, so the story is rejected.
- **Why:** pytest's dotted `classname`, jest-junit's describe title and go-junit-report's package path never match a changed file, so treating them as files kept commits that broke their own tests; a closed extension list errs toward rejecting, never toward keeping.
- **Refuted alternative:** Any name with a path separator or any dotted suffix, which still reads `tests.test_foo.TestFoo` or `github.com/acme/app/foo` as a file and keeps the broken commit.
