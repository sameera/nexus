
## 2026-12-19 — Attempts run without posting; the command posts the last one
- **Choice:** `deps.testRun` runs `runTestRun` with `post: false` and returns the rendered body; a new `postResult` dep posts the last attempt's body.
- **Why:** The command cannot know an attempt is the last until it sees the outcome, so posting has to follow the loop.
- **Refuted alternative:** Post every attempt and rely on analyze reading the newest.

## 2026-12-19 — Restore with reset --hard and clean -fd, never -x
- **Choice:** `restore` runs `git reset --hard <sha>` and `git clean -fdq`, then checks HEAD and a clean status.
- **Why:** It discards new files left by a failed attempt and keeps ignored caches, as D6 says.
- **Refuted alternative:** `git clean -x`, which would also wipe ignored build caches.

## 2026-12-19 — Compare a resumed story commit with the last checked commit
- **Choice:** On a resumed run the story check diffs the commit against `good`, the previous commit in the chain, via `changedFiles`.
- **Why:** Each commit is judged on its own changes only, and `good` is that commit's parent in the walk.
- **Refuted alternative:** Diff against `<sha>^`, which needs a new dependency method for the same result.
