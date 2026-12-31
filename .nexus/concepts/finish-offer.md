---
title: "Finish Offer"
aliases: ["finish a partly filed run", "partly filed run", "finish or new", "resume check", "unfiled draft", "start of an epic session"]
touches: ["planning-run-folder", "filing-repeat", "epic-draft-filing", "stub-promotion", "epic-approval-gate", "epic-regression-suite"]
last_updated_by: "#1285"
status: active
verification: verified
---

# Finish Offer

When a new epic session finds a run that began filing and then stopped, it offers to finish that run before it creates anything. The answer to finish is the lead's consent to the remaining writes, so no approval is asked again. An unfiled draft is offered in the same question.

## How It Works

The session lists every planning run folder first. A run is partly filed when its draft names its epic, when its derived filing body names one, or when its filing record says that writing began. Every other draft is unfiled. A folder that holds only an outline holds no draft and is not offered.

For each partly filed run, the session asks the filing command what remains. That call writes nothing to GitHub. The session then names the run, its epic, what is filed and each remaining step. A run the command refuses is named with the reason, and cannot be finished until that is mended.

One question follows, with finish, resume and new as the folders allow. Finish goes straight to filing, and the report says which issues each session filed. New leaves every listed folder as it is and takes a folder name not in use.

A run left by the older stage holds no approved content for the command. The session first writes the labels of the missing stories, and the decisions text of a discovery, from what the folder holds.

## Key Invariants

1. The question is asked before anything is created, and nothing is written to GitHub before its answer.
2. After finish, no approval question is asked, no second epic is created and each missing issue is created once.
3. The command is never asked about an unfiled draft at the start, because it would apply the ticked set before approval.
4. After new, the partly filed run's draft, approved text and issue numbers are unchanged, and it can still be finished.
5. A typed issue number is matched to a run before the unplanned label is judged. The number may be the epic's or the promoted stub's.
6. The resume option skips the question only when exactly one run can be continued and it is an unfiled draft.

## Integration Points

- [planning-run-folder](planning-run-folder.md) — each run found here is one such folder, and a new run never takes a listed run's folder.
- [filing-repeat](filing-repeat.md) — does the finishing, from the run folder alone and in a new process.
- [epic-draft-filing](epic-draft-filing.md) — the command that says what remains and then files it.
- [stub-promotion](stub-promotion.md) — a stub that a partly filed run already promoted gets this offer, not a refusal as already planned.
- [epic-approval-gate](epic-approval-gate.md) — an unfiled draft resumes at this gate; a finished run skips it.
- [epic-regression-suite](epic-regression-suite.md) — one task answers finish and checks that exactly the missing stories are created.

## Decision Log

### 2026-12-29 — #1310 — A partly filed run is recognised by its folder and finished on one answer

The stage used to offer only a draft that named no epic. A run that filed its epic and then stopped was never offered, so the lead could not complete it from a new session.

The signs are read from the whole folder, because the command saves the epic's number on the derived body before it copies it to the draft. Refuted alternative: look only at the number on the draft. It is simpler, and it misses a run that stopped between those two steps.

All offers share one question, because two questions in a row would hide one choice behind the other. The resume option never finishes a partly filed run without asking. Refuted alternative: let it finish a single such run by itself, which saves one answer. That answer is the consent to the remaining writes. The accepted cost is that the lead sees the question on every start until the run is finished or its folder is deleted.

The command marks its record before its first write. So a run without that mark has no approved content held by the command, and the session supplies the missing values. Refuted alternative: test for a missing record, which misses a run whose record holds only a selection.

### 2026-12-31 — #1285 — A run that stopped at its outline is not offered

The stage now writes an outline of the stories before the draft. A run that stops there has nothing the approval digest could show, so it is not an unfiled draft. A new run sizes from its own outline and never from one left behind.
