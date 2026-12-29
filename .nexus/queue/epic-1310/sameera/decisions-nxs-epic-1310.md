## 2026-12-28 — Offered reading list stays for the command (#1318)
- **Choice:** The stage no longer removes `reading-list.json` before the checking call; on a resumed draft it re-runs `nexus reading-list --input` first, so the offer matches the draft's `concepts:`.
- **Why:** The command needs the offered list to apply a typed number that names a page, and a stale offer would overwrite a hand-added page.
- **Refuted alternative:** Keep removing it and apply page flips with `reading-list --apply` in the stage, which would pass the command a different set of numbers than the lead typed.

## 2026-12-29 — Finishing splits on the filing record's `written` flag (#1319)
- **Choice:** A partly filed run without `"written": true` is treated as left by the stage before `nexus epic-file`, so the stage writes its labels and decisions text first.
- **Why:** The command sets the flag before its first write, so a run without it has no approved content held by the command.
- **Refuted alternative:** Test for a missing `epic-filing.json`, which misses a run whose record holds only a selection.

## 2026-12-29 — Seed the finish task from a real stopped run
- **Choice:** the eval task's run folder is a copy of what `nexus epic-file` wrote when the second story's create failed, with the epic and one story held as canned issues.
- **Why:** a hand-written filing record would drift from the command's format, and two missing stories show that each one is created once.
- **Refuted alternative:** have the task build the folder by running the command during seeding; the harness seeds files only, and #1320 changes no harness code.

## 2026-12-29 — Where the comparison of epic #1310 is kept
- **Choice:** the full printed comparison is a comment on story #1321; the changelog entry holds the stage file's sizes.
- **Why:** it repeats the pattern of #1308, and the run folders it is printed from live outside the checkout.
- **Refuted alternative:** commit the printed comparison as a file in the repository.
