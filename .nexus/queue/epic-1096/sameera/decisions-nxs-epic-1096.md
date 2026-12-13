## 2026-12-13 — Serves check as its own command with --approved
- **Choice:** New read-only `nexus record-serves`; a revision passes the approved body as `--approved` and the check skips when that record carries no statements.
- **Why:** The toolkit, not the model, must decide whether the check applies (D3), and the amendment check cannot see the approved record.
- **Refuted alternative:** Fold the check into `razor-check --record`, which has no GitHub reads and no view of the approved body.
