---
title: "Approved-Set Filing"
aliases: ["filing the approved set", "issue-first filing", "feature navigation index", "checking call", "filing call", "completion report of the epic stage"]
touches: ["epic-approval-gate", "epic-draft-filing", "applied-selection"]
last_updated_by: "#1285"
status: active
verification: verified
---

# Approved-Set Filing

After the approval digest, the epic stage files the epic issue and one issue per approved story through the filing command. A first call checks everything and writes nothing to GitHub, and a second call files. The stage creates no issue by any other means and commits nothing.

## How It Works

The stage supplies only what takes judgment: each story's labels, the feature's one line, the stub's line and estimate, and the decisions text of a discovery. The command does the rest, the design label and the feature navigation index included.

The checking call gets the draft as the reviewer read it and what the lead typed after approve, unchanged. When it refuses the selection, nothing was applied. The stage shows the same checklist again with the refused numbers and the reason, and the lead types a whole new selection.

When stories were left out or numbers were typed, the stage derives the complexity, its drivers and any banner again and runs the epic gate on the edited draft. A gate finding that needs a change to an approved line files nothing and returns to the approval choice. The filing call names no numbers.

The report repeats the command's result. An incomplete filing is reported as incomplete, with each step that remains, and the stage files nothing by hand.

On a resumed draft the offered reading list is first matched to the draft, so the checklist shows pages added by hand.

## Key Invariants

1. Filing commits nothing at planning: the epic issue precedes its story children, and a re-run reuses an already-filed one.
2. ~~The epic and its stories resolve their target repository independently; later stages address the epic where it was filed.~~ When epics and stories go to different repositories, the stage files nothing, names both and keeps the run folder. Later stages address the epic where it was filed.
3. Stories are sequenced from the draft's ordering block.
4. The checking call comes before every filing after an approval, and a filed set that differs from the approved one stops the run.
5. Once a selection was applied to a draft, the stage takes no more numbers for it, also in a resumed session. It offers plain approve or revise, and passes on nothing typed after approve.
6. The stage edits no draft to apply a selection.

## Integration Points

- [epic-approval-gate](epic-approval-gate.md) — the gate whose approval this filing follows.
- [epic-draft-filing](epic-draft-filing.md) — the command the stage calls twice, first to check and then to file; it refuses separate epic and story repositories.
- [applied-selection](applied-selection.md) — applies the typed numbers in the checking call, and refuses a faulty selection before anything changes.

## Decision Log

### 2026-10-09 — #896 — Split from epic-approval-gate
The gate page passed its own-content cap when the digest gained the reading list. What approval files, and in what order, does not depend on what the digest shows, so each half loads on its own. The text moved without change. Refuted alternative: drop the repository-resolution rule to fit, which would lose the reason later stages address the epic where it was filed.

### 2026-12-28 — #1309 — Reciprocal link from epic-draft-filing

Mechanical reciprocity fan-out. The epic-draft-filing page names this page because it does this filing as one command and keeps this order of creates; it refuses separate epic and story repositories. Nothing this page already states has changed.

### 2026-12-29 — #1310 — The stage files through the command, in a checking call and a filing call

The stage filed by hand from long instructions, and no test could show a dropped step. It now keeps judgment only. Reasons for the removed steps moved to the stage's design document, which no instruction loads.

Every approval makes the checking call, because even a plain approval can leave drafted stories out, and the result says so. Refuted alternative: check only when the approval changes the set. The model would have to work that out, and a wrong answer files without the gate's report.

The draft is handed over unedited, because the command can only defer a story it can see was left out. The filing call names no numbers. Refuted alternative: repeat them there, which the command refuses when a gate finding led to an edit of a checklist line.

After an applied selection the same number names another line, so no new numbers are taken. Refuted alternative: put the kept draft back and show the full checklist again. A plain approval on it would apply the earlier numbers again, and the lead's own edits would be lost.

The offered reading list stays in place for the command, which needs it to read a number that names a page. Refuted alternative: apply page flips in the stage, which would hand over other numbers than the lead typed.

Separate repositories are refused until #1394 is fixed, and the hand-written steps are not kept for them, because those steps did not work there either. Refuted alternative: fix #1394 first, which would make every other team wait. No working pipeline breaks, so this shipped as a minor release.

### 2026-12-31 — #1285 — What follows approve reaches the command unread

The numbers are now typed after the word approve, in the same answer. The stage passes that text on as one argument in which nothing is expanded, because it now arrives unfiltered and could otherwise change the call. Refuted alternative: let the stage filter the text first, which would put its own reading between the lead and the command.

A third choice used to be missing after an applied selection, and that alone stopped a second one. With numbers typed after approve, the stage needs a rule. The command reads the same number typed again as a repeat of the first selection, so the run could file without the flip the lead named.
