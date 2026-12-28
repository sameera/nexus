---
title: "Owner-Applied Amendment"
aliases: ["apply pending changes", "record checkpoint apply offer", "apply the promised changes", "offer question", "approval code"]
touches: ["decision-record", "removal-gate", "clean-body-assertion"]
last_updated_by: "#1309"
status: active
verification: verified
---

# Owner-Applied Amendment

A decision record can promise a change to the wording of its epic or of one of its stories. When the lead who opened the epic runs the design stage, the pre-filing checkpoint offers to put that wording on the issues. One command makes the edit, only after the lead picks the offer, and the live issues then decide which blockers are cleared.

## How It Works

The checkpoint first runs the read-only amendment check and shows the whole checklist. A preview then reads who opened the epic, which account is signed in, which stories sit under the epic, and the text of each issue a pending change names. The preview writes nothing. It lists each change it can apply with the exact old and new wording, each change it cannot apply with the reason, and an approval code. When at least one change can be applied, a two-option question comes before the four-exit question: apply the changes, which is recommended, or continue without applying. With nothing applicable, the checkpoint asks only the four-exit question.

The apply repeats every preview test on freshly read issues and writes nothing if the code no longer matches the draft. It sends one edit per issue. After any apply, the checkpoint starts again, and the amendment check alone marks a change amended and removes its blocker.

## Key Invariants

1. An epic or story issue's text is edited only after the lead selects the apply option, and only by the one apply command.
2. The amendment check never edits an issue.
3. The signed-in account must be the account that opened the epic, checked in the preview and again before writing; when either cannot be read, nothing is offered or written.
4. Only the epic and the stories listed under it, matched by repository and number, can be edited; the decision record never can.
5. A change is applied only when its new wording is absent and its old wording appears exactly once, both exactly and ignoring case and spacing; a promised addition is never applied.
6. An edit leaves every other byte of the issue's text, and its title, labels, state and comments, unchanged.
7. A run that skips the checkpoint, such as an as-built run, never edits epic or story text.

## Integration Points

- [decision-record](decision-record.md) — the stage whose pre-filing checkpoint carries the offer, for the record's promised changes to its epic and stories.
- [removal-gate](removal-gate.md) — keeps its four exits; the offer is a separate question asked before them, and the checklist is rebuilt after every apply.
- [clean-body-assertion](clean-body-assertion.md) — every edited issue text is checked for drafting-time marks before it is sent, and an issue that fails is not edited.

## Decision Log

### 2026-12-14 — #1188 — The record checkpoint offers to apply the changes that block it

The checkpoint used to list each pending change as a blocker and leave the lead to copy the exact wording into GitHub by hand. That handoff protects an epic owner from having their scope changed by someone else, and it protects nobody when the lead running the stage opened the epic. The stage now offers to apply the changes in that case. This reverses the earlier rule that the record stage never edits epic or story text; the rule still holds for every other answer and every other runner. A command makes the edit, because a model rewriting a long issue body cannot promise to leave every other byte unchanged, and a command can be tested for it. The offer is its own question because the four-exit question is full and applying is not an exit. The live issues, not the edit's own report, decide what is cleared, so a failed or overwritten edit never reads as amended. Refuted alternative: add an apply switch to the amendment check. It lost because every run uses that check, and its value is that it can never write. Refuted alternative: let anyone with write access to the epic's repository apply the changes. It lost because write access is common in a team, and it would let a lead rewrite a colleague's scope.

### 2026-12-28 — #1309 — Reciprocal link from clean-body-assertion

Mechanical reciprocity fan-out. The check this page runs before each edit moved from derived-filing-body to its own page, so the link now points there and the link to derived-filing-body is removed. Nothing this page already states has changed.
