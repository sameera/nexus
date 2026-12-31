---
title: "Planning Run Folder"
aliases: ["run folder", "planning scratch folder", "draft folder"]
touches: ["epic-approval-gate", "issue-sourced-planning", "distiller", "eval-outcome-grader", "epic-regression-suite", "epic-target-suite", "epic-draft-filing", "filing-repeat", "finish-offer", "right-size-gate"]
last_updated_by: "#1285"
status: active
verification: verified
---

# Planning Run Folder

A planning run keeps everything it drafts inside one folder under the checkout's gitignored scratch area, named once before the run decides whether to draft a full epic or file decomposition stubs. The folder holds the outline the run was sized from, the draft, its source text, the derived filing body, and any stub work items; the approval gate reports its path beside the digest so a reviewer can open the full stories. The run deletes its own folder only once every issue it produces has filed; any other ending leaves the folder in place so the run can resume.

## How It Works

The folder sits one level deeper than the shape the drain recognises and carries no close record, so the drain never lists, ages or drains a planning draft by construction. The run name is fixed at the run's first write: the stub's issue number in promotion mode, a short slug of the capability description in intent mode, because the feature is not asked until filing and there is no epic slug yet when a run decomposes into stubs, or the discovery folder's slug in discovery mode. When a partly filed run already holds that name, a new run adds a number to it. Path derivation and removal both go through the toolkit, never shell in a command's own prose, since removal is a guarded delete inside the lead's checkout.

## Key Invariants

1. A run folder sits one level deeper than the shape the drain recognises, so a draft is never mistaken for a drainable entry.
2. The folder is named once, before the right-size gate, for the run's whole life.
3. Everything the run sizes from or files from lives only in the run's own folder.
4. The folder is removed only once every issue the run produces has filed without error; any other ending leaves it intact.
5. A run writes and removes only its own folder; two runs never share one. Before it has a folder, a new session may ask the filing command what remains of a partly filed run, which leaves that run's draft and approved text unchanged.
6. The gate names the folder's path beside the digest; the same path a revise edits and a resume reads.
7. Path derivation and removal are both performed by the toolkit, never by shell in command prose.

## Integration Points

- [epic-approval-gate](epic-approval-gate.md) — names this folder's path beside the digest it renders.
- [issue-sourced-planning](issue-sourced-planning.md) — the epic materializes from this folder's draft before it is filed as issues.
- [distiller](distiller.md) — never lists or ages a planning draft, because neither its shape nor a close record matches what the drain looks for.
- [eval-outcome-grader](eval-outcome-grader.md) — finds this folder through the toolkit's listing and checks that it was removed or kept, as the task expects.
- [epic-regression-suite](epic-regression-suite.md) — two tasks seed an unfiled draft in this folder and resume it.
- [epic-target-suite](epic-target-suite.md) — two of its tasks resume a draft seeded here, and its checks read the drafts kept from here at each question.
- [epic-draft-filing](epic-draft-filing.md) — files only a draft directly inside this folder, and removes the folder after a complete result.
- [filing-repeat](filing-repeat.md) — keeps the filing record and the ledgers here, so a new process can finish the filing.
- [finish-offer](finish-offer.md) — lists these folders at the start of a session and offers to finish or resume the run each one holds.
- [right-size-gate](right-size-gate.md) — writes the outline here before the draft, and compares a resumed draft with it.

## Decision Log

### 2026-09-17 — #638 — The draft moves from harness session scratch into the checkout's own scratch folder

Before this epic, a planning draft lived in the harness's own temporary folder, outside the checkout, so a reviewer stopped at the approval gate had no practical way to open a full story before deciding, and an abandoned draft died with the session. The draft now lives in a run folder under the repository's already-gitignored scratch area, one level deeper than the shape the drain recognises, so it is provably not a drainable entry by construction rather than by a fourth case taught to the drain. The gate now names the folder's path beside the digest, and a run deletes its own folder only once every issue it produces has filed. Refuted alternative: teach the distiller to skip planning drafts directly. Rejected because it would give the drain a fourth case to keep in sync with a separate command, turning "the drain lists what it listed before" into a property that must be tested rather than one guaranteed by position alone.

### 2026-12-19 — #1261 — The intent-mode folder is named from the intent, not the feature

The epic stage no longer asks for the feature before drafting, so no feature slug exists when the folder is named. The folder now takes a short slug of the capability description in intent mode. The name only identifies the folder. A resume is unaffected, because it finds every planning folder by listing them, not by rebuilding the name.

### 2026-12-19 — #1266 — Promotion mode names the folder from the stub's issue number

The page said promotion mode named the run folder from the epic slug. The epic stage names it from the stub's issue number instead. This was found while the distillation of #1261 patched this page. No behaviour changed; only the page's description was wrong.

### 2026-12-24 — #1291 — Reciprocal links from eval-outcome-grader and epic-regression-suite

Mechanical reciprocity fan-out. The run-folder grader checks that this folder was removed after a complete filing or kept otherwise, and two regression tasks resume a draft seeded in it. Nothing about this page's own behaviour changed.

### 2026-12-26 — #1292 — Reciprocal link from epic-target-suite

Mechanical reciprocity fan-out. Two target tasks resume a draft seeded in this folder, and the eval gate copies the drafts it holds at every question. Nothing about this folder's own behaviour changed.

### 2026-12-28 — #1309 — Reciprocal links from epic-draft-filing and filing-repeat

Mechanical reciprocity fan-out. The epic-draft-filing page names this page because it files only a draft directly inside this folder, and removes the folder after a complete result. The filing-repeat page names this page because it keeps the filing record and the ledgers here, so a new process can finish the filing. Nothing this page already states has changed.

### 2026-12-29 — #1310 — A new session may look into a partly filed run, and never takes its folder

The epic stage now offers to finish a run that stopped partway. To name what remains, a new session asks the filing command about another run's folder. The old rule said that a run reads only its own folder, so it was rewritten. The call may save a list of already filed stories into an old run's folder. It changes no draft and nothing on GitHub.

Folder names come from the description or the stub's number, so the same start would reopen the old run's folder. A new run therefore adds a number to a name already held by a partly filed run. An unfiled draft the session listed keeps its folder in the same way. How such runs are recognised is on [finish-offer](finish-offer.md).

### 2026-12-31 — #1285 — The folder also holds the outline

The epic is now sized from an outline of its stories, kept as its own file here. A new session reads the draft file as an unfiled draft and would offer to resume it at the digest, so the outline cannot live in that file. Refuted alternative: keep it only in the conversation, where a summary could lose it before the draft is compared with it. A new run replaces an outline an earlier run left. The third invariant now covers the outline, and its list of files is left to the opening paragraph, which names them all.
