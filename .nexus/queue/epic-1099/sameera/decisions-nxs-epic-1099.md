## 2026-11-29 — The preflight writes the resolved epic through the resolver's own writer
- **Choice:** The implement command's resolve step writes epic.md with `writeMaterializedEpic`, the same writer and options (`singleRepo`) the `nexus epic-resolve` verb uses, and keeps the path in the epic facts.
- **Why:** D1 needs a file the sessions can read, and calling the same library keeps the file byte-identical to the verb's without starting a subprocess.
- **Refuted alternative:** Spawn `nexus epic-resolve` from the command; it resolves the epic a second time and parses JSON back for a path the command can compute.

## 2026-11-29 — Refuse in preflight when git does not ignore the resolved epic
- **Choice:** The preflight refuses, before the branch exists, when the resolved epic.md sits in the checkout and git does not ignore it, naming `.nexus/tmp/` as the fix.
- **Why:** The file is written before the clean-tree check, so without this the lead would see a misleading "uncommitted changes" refusal; the plan file and the HLD copy already refuse the same way (G21).
- **Refuted alternative:** Write the file after the clean check; the first session would then start with a dirty tree and the story check would read it as the agent's leftover.

## 2026-11-29 — The skill gate counts any mention of the skill's name, not only invocations
- **Choice:** `retired-skill-invocations.ts` fails on any line of a shipped component body, outside the skill's own folder, that names `nxs-epic-resolve` as a whole token, prose included.
- **Why:** D2 says every place that resolves an epic names the command "including prose mentions", and a prose mention sends a reader to the skill as surely as a slash invocation does.
- **Refuted alternative:** Extend the code-span invocation scanner in `component-invocations.ts`; it reads only code spans, so a prose mention would pass.

## 2026-11-29 — Each story session names tests for its own decisions' guarantees; the last covers the rest
- **Choice:** A story session writes named tests for the guarantees its delivered decisions carry, and the last story the run builds also covers every guarantee still without a named test, including preserved behaviour.
- **Why:** With one session per story, "every guarantee of the record" in each prompt would have every session test every guarantee, and leaving preserved behaviour to no one would leave it untested.
- **Refuted alternative:** Keep the epic-wide rule in every story prompt; each session would duplicate tests for guarantees other stories deliver.

## 2026-11-29 — A failed push or draft-PR call after a story stops the run instead of retrying
- **Choice:** After a story passes its check, a failed push or a failed attempt to open the draft pull request stops the run at once, naming the push or pull-request stage.
- **Why:** The retry-at-the-next-commit rule existed only because the branch watcher pushed while the session kept working; with the push between sessions there is no next commit to retry at before the next story starts, and G12 needs the commit published first.
- **Refuted alternative:** Retry the call a fixed number of times; it adds a timing policy the record does not ask for, and a re-run already resumes from the checked commit.
