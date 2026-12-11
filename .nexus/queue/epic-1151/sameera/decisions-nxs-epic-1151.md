## 2026-12-11 — Scoped mode follows any trusted verdict with judgments
- **Choice:** The command reads the newest trusted verdict once before the first analyze round and passes `--resolve` whenever a verdict with judgments is on the pull request, which also replaces the separate "after posted answers" flag.
- **Why:** Mechanism step 4 states one rule (scoped when a trusted verdict exists), and a verdict without judgments would make the scoped run stop with nothing to carry.
- **Refuted alternative:** Pass `--resolve` only after a fix round and on a re-run, keeping the answers flag as a second path.

## 2026-12-11 — The push after an escalation runs no test run
- **Choice:** After a fix round with escalations and new commits, the command runs today's post-fix checks (session exit status, checkout on the run branch), pushes, and stops; it runs neither the head wait nor `nexus test-run` for that head.
- **Why:** The record's D4 and mechanism step 7 name only "the post-fix checks it runs today" and the push, and the head wait (D6) is tied to a test run that follows the push.
- **Refuted alternative:** Run the test run on the pushed head before stopping, so the stop names a tested head.
