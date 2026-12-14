## 2026-12-13 — Serves check as its own command with --approved
- **Choice:** New read-only `nexus record-serves`; a revision passes the approved body as `--approved` and the check skips when that record carries no statements.
- **Why:** The toolkit, not the model, must decide whether the check applies (D3), and the amendment check cannot see the approved record.
- **Refuted alternative:** Fold the check into `razor-check --record`, which has no GitHub reads and no view of the approved body.

## 2026-12-13 — Coverage list stored as its own judgments-block field
- **Choice:** `coverage` entries `{ criterion, mark, guarantees }` beside `results`, rendered into the evidence table's mark column.
- **Why:** The record says earlier releases refuse a mark on a criterion result, but skip unknown block fields.
- **Refuted alternative:** A `mark` on criterion results.

## 2026-12-13 — Gaps stored as a `gaps` list in the judgments block
- **Choice:** Optional `gaps` list of `<story>:AC<k>` beside `coverage`, rendered as one line under "Worth a look".
- **Why:** Earlier releases skip unknown block fields, and a list outside the item registry cannot reach any count.
- **Refuted alternative:** Gap entries inside `coverage` with no mark, which earlier-release-safe parsing of marks would not tolerate.
