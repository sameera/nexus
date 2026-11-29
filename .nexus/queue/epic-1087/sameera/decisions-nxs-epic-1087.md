## 2026-11-28 — One tag matcher module shared by implement, test-run and analyze
- **Choice:** The epic-qualified tag form and its matcher live in `libs/portable-tools/src/guarantee-tags.ts`, and the implement prompt builds its example tags through the same function.
- **Why:** D1 says the implement instructions and the name matcher share one form, so one function writes it and one regex reads it.
- **Refuted alternative:** A matcher in `@nexus/epic-verdicts`, beside close; close only copies marks and never reads test names, so it needs no matcher.
