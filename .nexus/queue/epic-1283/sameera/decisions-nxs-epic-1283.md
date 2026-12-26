## 2026-12-26 — The pinned commands of the epic stage are a committed list
- **Choice:** The test that no command was lost compares the stage with `epic-stage-commands.json`, generated once from the stage at commit a5165739.
- **Why:** The test must also run in a shallow clone, where that commit is missing.
- **Refuted alternative:** Read the pinned text with `git show` during the test.

## 2026-12-26 — Instructions inside a razor passage stay, even where the razor says the same
- **Choice:** The order and heading of an attached plan in `source.md`, and the fields of a checklist line, stay in the stage.
- **Why:** The sorting table tests "tells the run to write something" first, and existing tests pin both.
- **Refuted alternative:** Cut both and point at the razor's sections 2 and 8.

## 2026-12-26 — A resumed run loads the asset contract itself
- **Choice:** The resume step tells the run to load `nxs-assets` when the draft has a stored check result.
- **Why:** The stage loaded the contract only when `--assets` was passed, and a resumed run now needs the rules that left the stage.
- **Refuted alternative:** Keep a copy of the attach and clean-body rules in Phase 6 for the resumed case.

## 2026-12-26 — The two opening bullets on planning stay until story #1306
- **Choice:** The bullets "Nothing is committed at planning" and "Oversized scope decomposes to stubs" are untouched, and the test on restated invariants skips them while they exist.
- **Why:** The epic gives their removal to #1306, and the new block already holds what they state.
- **Refuted alternative:** Cut the invariant words out of both bullets now.
