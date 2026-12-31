## 2026-12-31 — Where the saved intake lives
- **Choice:** `.nexus/tmp/saved-intake/<owner>-<repo>-<n>/`, with the filer's own kept ledgers as the record of filed numbers.
- **Why:** A folder not named `intake-<n>` can never be drained as an entry, and the ledgers already make a batch repeat-safe.
- **Refuted alternative:** A saved file inside `.nexus/tmp/intake-<n>/`.

## 2026-12-31 — A typed name that matches no listed feature
- **Choice:** At a follow-up line it is a new feature, shown as new before approval.
- **Why:** The gate is shown again, so a typing mistake is visible before anything is filed.
- **Refuted alternative:** Require a `new` keyword and leave the line unchanged otherwise.

## 2026-12-31 — Epic repository for a batch filed with --issues-repo
- **Choice:** The epic rule reads `epic-repo` (or `issues-repo`), else the `--issues-repo` target, else the checkout.
- **Why:** Close, intake and the deferral stub pass the epic repository through that flag.
- **Refuted alternative:** Ignore the flag and always read the checkout when no setting names a repository.

## 2026-12-31 — How close learns an epic has no planning block
- **Choice:** The epic resolver reports `planningBlock` beside the resolved epic.
- **Why:** The rebuilt markdown has frontmatter either way, and the printed remedy differs.
- **Refuted alternative:** A second read of the epic's body in close.
