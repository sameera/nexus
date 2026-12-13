## 2026-12-13 — Prefix-less Old wording: check the post-edit line, unique match only
- **Choice:** When an amendment's Old wording has no `AC<k>:` ID, rebuild the one live line it matches (Old replaced by New, or the line holding New once applied) and report only a struck-out line that is still a checklist item; stay silent when no single line matches.
- **Why:** The ID stays on the live line after a text swap, so only removals can break it, and a guessed line would raise a false BLOCKER at approval.
- **Refuted alternative:** Applying the reword rules to the ID found on the live line, which flags every valid prefix-less reword as id-dropped.
