## 2026-12-28 — Offered reading list stays for the command (#1318)
- **Choice:** The stage no longer removes `reading-list.json` before the checking call; on a resumed draft it re-runs `nexus reading-list --input` first, so the offer matches the draft's `concepts:`.
- **Why:** The command needs the offered list to apply a typed number that names a page, and a stale offer would overwrite a hand-added page.
- **Refuted alternative:** Keep removing it and apply page flips with `reading-list --apply` in the stage, which would pass the command a different set of numbers than the lead typed.
