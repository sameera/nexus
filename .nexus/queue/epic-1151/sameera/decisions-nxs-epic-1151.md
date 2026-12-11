## 2026-12-11 — Scoped mode follows any trusted verdict with judgments
- **Choice:** The command reads the newest trusted verdict once before the first analyze round and passes `--resolve` whenever a verdict with judgments is on the pull request, which also replaces the separate "after posted answers" flag.
- **Why:** Mechanism step 4 states one rule (scoped when a trusted verdict exists), and a verdict without judgments would make the scoped run stop with nothing to carry.
- **Refuted alternative:** Pass `--resolve` only after a fix round and on a re-run, keeping the answers flag as a second path.
