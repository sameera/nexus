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
