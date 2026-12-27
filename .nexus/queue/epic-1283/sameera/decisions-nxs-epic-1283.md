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

## 2026-12-26 — The notes on the epic's shape leave one line of instruction behind
- **Choice:** The stage keeps "Add no timeline table, complexity appendix, glossary or Business Value section", and the rule that references stay bare. The rest of the notes moved.
- **Why:** The notes also told the run what not to write, and the record says an instruction inside a removed passage stays.
- **Refuted alternative:** Move every note and rely on the template alone, which never says that other sections are unwelcome.

## 2026-12-26 — Three of the five opening bullets stay, without their history
- **Choice:** The bullets on foggy scope, on a finished discovery and on excluding stubs from epic queries keep their instructions. Only the two bullets on planning and on stubs are removed whole.
- **Why:** Each of the three still tells the run what to do. The planning invariants block and Phases 2 and 2b hold what the other two said.
- **Refuted alternative:** Remove all five bullets.

## 2026-12-27 — The flag check is its own module beside the check on names
- **Choice:** `component-flags.ts` reuses the span reader of the check on command names and walks the command line itself.
- **Why:** The check on names cuts a command at the first `<`, bracket or bar, so it never sees most flags, and its results must not change.
- **Refuted alternative:** Teach the existing scanner about flags and give its result a new field.

## 2026-12-27 — A command with no synopsis fails only where an instruction runs it
- **Choice:** The check fails an instruction that runs such a command, not the declaration itself.
- **Why:** The retired subcommands of `epic-verdicts` are declared so that they can refuse, and they have no usage on purpose.
- **Refuted alternative:** Fail for every declared command without a synopsis.

## 2026-12-27 — Two details of the reading list moved into its usage
- **Choice:** The usage of `nexus reading-list` now says that direct matches come first and that a kept list includes hand edits.
- **Why:** The stage no longer says either, and no other text did.
- **Refuted alternative:** Keep both sentences in the stage.
