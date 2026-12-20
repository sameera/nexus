## 2026-12-20 — The ID step refuses a draft with no weakening lists
- **Choice:** A full run, and an answer run whose review must run, refuse a draft that has no `weakening` field.
- **Why:** The field is always written, even empty, so a skipped review cannot pass as a clean one.
- **Refuted alternative:** Treat a missing field as two empty lists.
