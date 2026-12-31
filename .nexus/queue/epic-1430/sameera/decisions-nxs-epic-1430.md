## 2026-12-31 — Where the saved intake lives
- **Choice:** `.nexus/tmp/saved-intake/<owner>-<repo>-<n>/`, with the filer's own kept ledgers as the record of filed numbers.
- **Why:** A folder not named `intake-<n>` can never be drained as an entry, and the ledgers already make a batch repeat-safe.
- **Refuted alternative:** A saved file inside `.nexus/tmp/intake-<n>/`.

## 2026-12-31 — A typed name that matches no listed feature
- **Choice:** At a follow-up line it is a new feature, shown as new before approval.
- **Why:** The gate is shown again, so a typing mistake is visible before anything is filed.
- **Refuted alternative:** Require a `new` keyword and leave the line unchanged otherwise.
