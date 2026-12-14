---
title: "Guarantee Evidence"
aliases: ["evidence mark", "tested or judged", "executable evidence", "epic-qualified ID", "named test", "test-run command", "nexus test-run", "test-run result", "test check", "test-fit reviewer"]
touches: ["conformance-gate", "unattended-epic-implementation", "implement-fix-loop", "durable-close-record", "verdict-layout", "answer-recording-run", "criterion-evidence"]
last_updated_by: "#1096"
status: active
verification: verified
---

# Guarantee Evidence

Each guarantee in a decision record gets an evidence mark in the analyze verdict: tested, judged or failing. A guarantee is tested only when a test named after it passed in a suite run Nexus started, and the test check accepted it. Close collects the marks per epic, so the judged list shows which guarantees still rest only on model judgment.

## How It Works

A named test carries the epic's issue number, a colon and the guarantee's ID in its name. A separate test-run command, with no model, runs the declared test command at the pull request's head on a clean checkout. It reads that command from the base branch's settings unless the lead names one. It posts the head, the exit status and each named test's outcome, read from a fresh report file, as a marked comment on the pull request. The implement command runs it before every analyze round. On a hand-built pull request, the lead does.

Analyze reads the newest trusted result for the exact head it judges. Its test check sets aside skipped, unrun and failed tests. A fresh-context reviewer then judges whether each guarantee's tests assert, were not weakened, and exercise its text. The toolkit computes each mark from that data. Close copies the newest mark for each guarantee into the close record and the close comment.

## Key Invariants

1. A test whose name carries a guarantee ID without this epic's issue number, or only inside a longer token, never counts for that guarantee.
2. Analyze never runs the test suite. With no test-run result for the analyzed head, every guarantee is marked judged, and the verdict names the test-run command.
3. The toolkit computes every mark from the recorded test-run result and the test check. The analyze model never writes a mark.
4. A guarantee whose named test failed is marked failing and is reported as one critical departure that cites the failing test.
5. A test command that writes no report still gates on its exit status, but every guarantee is then marked judged.
6. A named test deleted or weakened against the base, or a tag naming a guarantee the record does not carry, is a low finding that never blocks and counts for no guarantee.
7. A mark never adds a refusal at close. Analyze still judges every guarantee from the code.

## Integration Points

- [conformance-gate](conformance-gate.md) — the gate whose verdict carries the marks; the test check is its first step.
- [unattended-epic-implementation](unattended-epic-implementation.md) — writes the named tests and runs the test-run command before every analyze round.
- [implement-fix-loop](implement-fix-loop.md) — marks the pull request ready only with a passing test-run result for the newest verdict's head.
- [durable-close-record](durable-close-record.md) — carries one evidence line per guarantee, copied from the newest verdict that covered it.
- [verdict-layout](verdict-layout.md) — shows each mark as a field separate from the code verdict.
- [answer-recording-run](answer-recording-run.md) — on a moved head, the marks use only a test-run result for the new head.
- [criterion-evidence](criterion-evidence.md) — the criterion marks worked out from this page's guarantee marks, for the criteria each guarantee cites.

## Decision Log

### 2026-11-29 — #1087 — Guarantees get their evidence from tests Nexus runs itself

Analyze decided each guarantee by reading code, and the implement command trusted the agent's report that the tests passed, so an agent could weaken a test and nobody would notice. Now each guarantee is linked to a test named after it, and Nexus runs and checks those tests itself. The tag carries the epic's issue number because guarantee IDs restart at G1 in every record, and a bare ID would credit an old epic's test to a new guarantee. Running the suite is a separate command, so a hand-built pull request gets the same result in the same form. Close records the marks so that the judged list can decide whether formal verification (#1081) is worth doing. Refuted alternative: analyze runs the suite itself in its worktree when no result exists. Every pull request would get a result with no extra step, but that worktree installs no dependencies, so environment failures would become false critical departures that block close.

### 2026-12-14 — #1096 — Reciprocal link from criterion-evidence

Each criterion a guarantee cites now gets a mark worked out from the marks of the guarantees that cite it. How a guarantee earns its own mark did not change.
