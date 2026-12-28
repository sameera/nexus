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

## 2026-12-27 — a failed epic create unfixes the recorded content
- **Choice:** The filing record is marked written before the epic filer is called, and unmarked when it returns with no epic number.
- **Why:** A stop during the create keeps the approved content, while a refused create still lets the lead correct the draft.
- **Refuted alternative:** Fix the content at the first attempt.

## 2026-12-27 — a held stage run writes no filing record
- **Choice:** When a half-filed stage run has a story that may already exist, the command writes nothing and records nothing.
- **Why:** A repeat then matches again after the lead linked or renamed the issue.
- **Refuted alternative:** Record the match and keep a held list to re-check.

## 2026-12-27 — the stage's refs stay known to the story filer
- **Choice:** A continued run seeds the command's ledger with each filed story under both the command's ref and the stage's.
- **Why:** A body the stage filed may still hold its own ref, which the last filer pass then resolves.
- **Refuted alternative:** Seed the command's refs only and report such a ref as unresolved.

## 2026-12-27 — kind markers are confirmed in their own module
- **Choice:** The parent-link warnings are no longer read from the filer's output; the children are read back from GitHub.
- **Why:** The read-back covers links that failed in an earlier process, which the output cannot.
- **Refuted alternative:** Keep reading the output and add the read-back for markers only.

## 2026-12-27 — the inputs file key for the feature's line is `statement`
- **Choice:** `epic-file.inputs.json` holds `labels`, `statement` and `decisions`.
- **Why:** The record lists the values but names no keys.
- **Refuted alternative:** A nested `feature` object.

## 2026-12-27 — a feature issue this run filed is known by its ledger
- **Choice:** A path with an entry in the run's feature ledger is owned by the run, and is not put through the lookup.
- **Why:** The lookup refuses an issue that lacks its marker, which a repeat has to set first.
- **Refuted alternative:** Run the lookup and treat `not-a-feature` on the ledger's issue as a marker to set.

## 2026-12-27 — no feature issue is filed once the epic exists
- **Choice:** A continued run whose draft names no feature issue files none.
- **Why:** It would be created after the epic, against the order of creates.
- **Refuted alternative:** File it and edit the epic body to name it.

## 2026-12-27 — the deferral stub's line is checked as one line of prose
- **Choice:** A stub line that is several lines, or holds a list mark, drafting mark or story reference, is refused before the first write.
- **Why:** It is the only free text in the stub body, which must hold no acceptance criteria and no batch reference.
- **Refuted alternative:** File the caller's text as written.

## 2026-12-27 — a draft that records its stub is taken at its word
- **Choice:** When the draft already records `deferral_link`, the command files no stub, needs no line or estimate, and reports that stub as filed earlier.
- **Why:** The stage records the number the same way, so a run it left half filed keeps its stub.
- **Refuted alternative:** Trust only the stub batch's own ledger.

## 2026-12-27 — a selection is recognised as applied by the draft differing from the one read
- **Choice:** The filing record keeps the draft as read; a draft equal to it gets the selection applied again, any other counts as applied.
- **Why:** It covers a stop before the edit and a put-back copy with one comparison, and stage edits to complexity or a banner stay allowed.
- **Refuted alternative:** An "applied" flag set after the edit, which a stop between the two would leave wrong.

## 2026-12-27 — a hand-edited draft has its ticked set applied again
- **Choice:** A repeat without `--select`, after checklist lines were edited, removes the stories the edited draft no longer ticks.
- **Why:** Otherwise the epic body would hold a story that gets no issue.
- **Refuted alternative:** File the edited draft as it stands.

## 2026-12-27 — a stop with a missing value still counts as reached
- **Choice:** With `--stop-before-filing`, missing values and a complexity to derive are listed and the call succeeds; bad bodies and labels still refuse.
- **Why:** The stop exists so the caller can learn what to write before filing.
- **Refuted alternative:** Refuse, as the filing call does.

## 2026-12-28 — a docs-tree draft without a feature path is not filed
- **Choice:** `feature_path` is asked for in a docs-tree repository also when the draft names no feature at all.
- **Why:** The stage names a feature for every epic it files, so such a draft is one whose answer was lost.
- **Refuted alternative:** Ask only when the draft names a feature without its path.

## 2026-12-28 — a deleted story is told from a renamed one by its text
- **Choice:** A story gone from the edited draft counts as left out, unless its unchanged text stands under a new title, and each new title answers for one story. When it cannot be told, the story is left out and a warning names both titles.
- **Why:** A rename would otherwise file a deferral stub for a story that is being filed.
- **Refuted alternative:** Compare titles only.

## 2026-12-28 — a link the attach would leave is found with the attach's own rewrite
- **Choice:** Each body is put through the shared rewrite with a stand-in address, and any link that still holds the path is refused.
- **Why:** It covers every form the attach leaves, a query or a path used as another link's label included, and cannot drift from it.
- **Refuted alternative:** Match only links that carry a fragment.

## 2026-12-28 — steps GitHub cannot confirm are worded as checks
- **Choice:** Without an answer from GitHub, closing the feature issue and posting the decisions comment are listed as "check whether to", and the navigation is read from the checkout.
- **Why:** Nothing in the run folder says whether they were done, and naming them as outstanding could be wrong.
- **Refuted alternative:** Record each finished step in the filing record.

## 2026-12-28 — an epic beside an unwritten filing record is the stage's
- **Choice:** When the filing record says nothing was written but the draft or the derived body records an epic, the record is set aside and the run is continued as one the stage started.
- **Why:** The command saves that it writes before it files an epic, so that epic is not its own, and the stage's ledger holds the stories already filed.
- **Refuted alternative:** Keep the record and merge the stage's ledger into it.

## 2026-12-28 — a child the command cannot explain stops every create, also under its own record
- **Choice:** Before a repeat creates a missing story, it matches the stage's ledger or the epic's children by title. A ledger entry or, without a ledger, a child that is not the command's own holds back the stories still missing.
- **Why:** The stage may have filed a story under another title, and a duplicate issue cannot be taken back.
- **Refuted alternative:** Create every story whose title no child has.

## 2026-12-28 — an unrelated child of the epic stops no create under the command's own record
- **Choice:** Replaces the entry above for children. Under its own filing record, the command reuses a child with a missing story's title and ignores every other child. An unmatched entry on the stage's ledger, and a failed read of the children, still hold the missing stories back.
- **Why:** Holding back on any unknown child broke the guarantee that a repeat creates each missing issue once, also when the stage had no part in the run.
- **Refuted alternative:** Hold back on every child the command did not file.
