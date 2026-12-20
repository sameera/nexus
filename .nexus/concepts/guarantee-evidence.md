---
title: "Guarantee Evidence"
aliases: ["evidence mark", "tested or judged", "executable evidence", "test check", "test result"]
touches: ["conformance-gate", "unattended-epic-implementation", "implement-fix-loop", "durable-close-record", "verdict-layout", "answer-recording-run", "criterion-evidence", "test-run-command", "test-weakening-review", "named-test-tag"]
last_updated_by: "#1272"
status: active
verification: verified
---

# Guarantee Evidence

Each guarantee in a decision record shows a test result in the analyze verdict: a named test passed at the analyzed head, a named test failed there, or nothing. The result is a fact about the test, never a grade of the guarantee. Close copies the newest result for each guarantee into the close record.

## How It Works

A named test carries the guarantee's tag in its name. The test-run command runs the suite at the pull request's head and posts each named test's outcome as a marked comment.

Analyze reads the newest trusted result for the exact head it judges. Its test check sets aside skipped, unrun and failed tests. The toolkit computes each test result from that data. Close copies the newest result for each guarantee into the close record and the close comment. It reads an older verdict's tested mark as passed, failing as failed, and judged as nothing.

## Key Invariants

1. Analyze never runs the test suite. With no test-run result for the analyzed head, no guarantee shows a test result, and the verdict names the test-run command.
2. The toolkit computes every test result from the recorded test-run result and the test check. The analyze model never writes one.
3. A guarantee whose named test failed in the posted test-run result shows that failure and is reported as one critical departure that cites the failing test. A failure in an earlier attempt of the same implement round does not count.
4. A test command that writes no report still gates on its exit status, but no guarantee then shows a test result.
5. A passed named test or no test result never adds a refusal at close and never changes a guarantee's verdict. A failed named test acts only through its critical departure. Analyze still judges every guarantee from the code.

## Integration Points

- [conformance-gate](conformance-gate.md) — the gate whose verdict carries each guarantee's test result; the test check is its first step.
- [unattended-epic-implementation](unattended-epic-implementation.md) — writes the named tests and runs the test-run command before every analyze round.
- [implement-fix-loop](implement-fix-loop.md) — marks the pull request ready only with a passing test-run result for the newest verdict's head.
- [durable-close-record](durable-close-record.md) — carries one test-result line per guarantee, copied from the newest verdict that covered it.
- [verdict-layout](verdict-layout.md) — shows each guarantee's test result as a field separate from the code verdict.
- [answer-recording-run](answer-recording-run.md) — on a moved head, the test results use only a test-run result for the new head.
- [criterion-evidence](criterion-evidence.md) — the guarantees each criterion is cited by; a criterion gets no mark from test results.
- [test-run-command](test-run-command.md) — posts the test-run result every test result shown is taken from.
- [test-weakening-review](test-weakening-review.md) — split from this page; reports weakened tests as high findings, which count for no guarantee.
- [named-test-tag](named-test-tag.md) — split from this page; decides which test counts for a guarantee and which guarantees need one.

## Decision Log

### 2026-11-29 — #1087 — Guarantees get their evidence from tests Nexus runs itself

Analyze decided each guarantee by reading code, and the implement command trusted the agent's report that the tests passed, so an agent could weaken a test and nobody would notice. Now each guarantee is linked to a test named after it, and Nexus runs and checks those tests itself. The tag carries the epic's issue number because guarantee IDs restart at G1 in every record, and a bare ID would credit an old epic's test to a new guarantee. Running the suite is a separate command, so a hand-built pull request gets the same result in the same form. Close records the marks so that the judged list can decide whether formal verification (#1081) is worth doing. Refuted alternative: analyze runs the suite itself in its worktree when no result exists. Every pull request would get a result with no extra step, but that worktree installs no dependencies, so environment failures would become false critical departures that block close.

### 2026-12-14 — #1096 — Reciprocal link from criterion-evidence

Each criterion a guarantee cites now gets a mark worked out from the marks of the guarantees that cite it. How a guarantee earns its own mark did not change.

### 2026-12-19 — #1257 — The implement command posts only the last attempt of a retried suite

The implement command now runs a failing suite again, at most twice, before each analyze round, and posts one result from the last attempt. Analyze reads the newest result for the head, and it dates a failing guarantee from the earliest failing result for that head. A posted early attempt could give a guarantee a failure date from a failure that a later attempt excused. A test that failed in all three attempts also failed in the last one, so a real failure still marks its guarantee failing. The test-run command a lead runs by hand still runs the suite once and posts that run. The trade-off: a guarantee whose named test failed once and then passed can be marked tested, and only the flaky line in the pull request's status section shows the flake. This narrows the #1087 entry on this page, where the one suite run Nexus made was the one it posted. Refuted alternative: post every attempt. It would keep a lasting record of each flake, but it adds up to three comments per round and goes against the epic's assumption that attempts appear only in the output.

The record's rewrites took this page over its word cap, so the test-run command moved to the new test-run-command page, with its three aliases. A task that changes how the suite is run and its result posted does not need the mark rules, and a task that changes how a mark is computed does not need the command's checks. This entry also records the new link to test-run-command.

### 2026-12-20 — #1272 — A named test's result is a fact about the test, not a grade of the guarantee

On sameera/raiden, 7 of 13 pull requests had a broken guarantee marked tested, so the tested and judged grades overstated safety. The verdict now shows only whether a named test passed or failed at the head, and close shows the newest result the same way. Weakened tests were ranked low, so no fix round acted on them; Nexus now ranks every reported weakening high, and the weakening review covers every existing test in a changed test file, tagged or not. A guarantee about UI, I/O or timing behaviour can carry a "No named test" statement, because the one-test-per-guarantee rule grew slow and flaky tests. A Go test carries its tag in a subtest name, and a tag found only in a comment is named on its guarantee's row. This narrows the #1087 entry on this page: a passing named test is no longer evidence that a guarantee holds, and the judged list for the formal-verification decision (#1081) is gone. Refuted alternative: keep the test-fit reviewer and show passed only when it accepts the fit. It filters mislabelled tests, but the raiden breaks passed that filter, and it turns the fact back into a grade.

The record's rewrites took this page over its word cap, so it split twice. The weakening review moved to the new test-weakening-review page, with the "test-fit reviewer" alias. How a test is tagged, and which guarantees need a named test, moved to the new named-test-tag page, with the "epic-qualified ID" and "named test" aliases. A task that changes how weakened tests are found, or how implement names tests, does not need the rules for what a test result means. Former invariants 1 and 6 are now named-test-tag's invariants 1 and 5. Former invariants 2, 3, 4, 5 and 7 are now invariants 1 to 5, in the same order.
