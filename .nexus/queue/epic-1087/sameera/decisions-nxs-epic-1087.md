## 2026-11-28 — One tag matcher module shared by implement, test-run and analyze
- **Choice:** The epic-qualified tag form and its matcher live in `libs/portable-tools/src/guarantee-tags.ts`, and the implement prompt builds its example tags through the same function.
- **Why:** D1 says the implement instructions and the name matcher share one form, so one function writes it and one regex reads it.
- **Refuted alternative:** A matcher in `@nexus/epic-verdicts`, beside close; close only copies marks and never reads test names, so it needs no matcher.

## 2026-11-28 — Base-branch settings read from the committed file, repository layer only
- **Choice:** `nexus test-run` reads `test-command` by `git show origin/<base>:.nexus/config/settings.yml` into a scratch folder and parses it with the one settings reader, without the hub layer.
- **Why:** G15 forbids the head's settings, and `test-command` is repository-specific, so the hub layer never carries it (G29).
- **Refuted alternative:** Check out the base in a worktree and run the full resolver there; heavier, and it would read the same single file.

## 2026-11-28 — Implement records the passing head from its own test run
- **Choice:** The ready step compares the newest verdict's head with the head of the passing `nexus test-run` the command itself just ran and posted.
- **Why:** During an implement run only the command posts a result (G13), so its own run is the result the pull request carries.
- **Refuted alternative:** Re-read the newest trusted result comment before ready; it adds a read that can only return what the command posted.
