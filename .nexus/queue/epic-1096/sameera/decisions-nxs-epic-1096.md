## 2026-12-13 — Serves check as its own command with --approved
- **Choice:** New read-only `nexus record-serves`; a revision passes the approved body as `--approved` and the check skips when that record carries no statements.
- **Why:** The toolkit, not the model, must decide whether the check applies (D3), and the amendment check cannot see the approved record.
- **Refuted alternative:** Fold the check into `razor-check --record`, which has no GitHub reads and no view of the approved body.

## 2026-12-13 — Coverage list stored as its own judgments-block field
- **Choice:** `coverage` entries `{ criterion, mark, guarantees }` beside `results`, rendered into the evidence table's mark column.
- **Why:** The record says earlier releases refuse a mark on a criterion result, but skip unknown block fields.
- **Refuted alternative:** A `mark` on criterion results.
