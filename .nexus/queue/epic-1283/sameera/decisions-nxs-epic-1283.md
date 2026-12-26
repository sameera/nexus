## 2026-12-26 — The pinned commands of the epic stage are a committed list
- **Choice:** The test that no command was lost compares the stage with `epic-stage-commands.json`, generated once from the stage at commit a5165739.
- **Why:** The test must also run in a shallow clone, where that commit is missing.
- **Refuted alternative:** Read the pinned text with `git show` during the test.

## 2026-12-26 — Instructions inside a razor passage stay, even where the razor says the same
- **Choice:** The order and heading of an attached plan in `source.md`, and the fields of a checklist line, stay in the stage.
- **Why:** The sorting table tests "tells the run to write something" first, and existing tests pin both.
- **Refuted alternative:** Cut both and point at the razor's sections 2 and 8.
