## 2026-12-03 — Fog anchor tag sits at the end of the entry (R1)
- **Choice:** `{off: ticket-<nn>-<slug>.md}` trails the label and the text.
- **Why:** the draft checker reads the label at the start and the quoted fragment inside it, so a trailing tag in braces leaves both untouched; a test pins that it passes and that a bad citation is still caught.
- **Refuted alternative:** a tag before the label, which would move the label off the start of the bullet the checker reads.

## 2026-12-03 — Drawing path under the nearest .nexus store
- **Choice:** `<.nexus>/tmp/discovery-graph/<folder-name>.svg`.
- **Why:** `.nexus/tmp/` is already gitignored, so "never committed" holds by location.
- **Refuted alternative:** the OS temp dir, which would differ between machines and not be findable from the checkout.
