## 2026-12-27 — nexus epic-file refuses what a later story delivers
- **Choice:** A non-empty `--select`, `--stop-before-filing`, a draft that records its epic, and a draft that owes a feature issue are refused before any write.
- **Why:** Filing without them would create issues the later stories cannot put right, such as a wrong filed set or a feature issue created after its epic.
- **Refuted alternative:** Accept the options and ignore them.

## 2026-12-27 — unfinished surrounding steps make a filing incomplete
- **Choice:** Assets, the decisions comment, docs-tree navigation and the deferral stub are listed under `remaining`, and the run folder is kept.
- **Why:** #1313 and #1314 are not built in this commit, and a complete result would remove the state they need.
- **Refuted alternative:** Report complete once every issue exists.

## 2026-12-27 — a failed parent link is read from the story filer's output
- **Choice:** The command marks the filing incomplete when the filer warns that a sub-issue link failed.
- **Why:** The read-back of parent links belongs to #1312, and the filer alone still reports success.
- **Refuted alternative:** Add the read-back of D9 now.
