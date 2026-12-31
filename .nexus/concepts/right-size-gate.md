---
title: "Right-Size Gate"
aliases: ["story outline", "outline rollup", "right-size question", "epic sizing", "story count warning", "growth notice", "oversized scope", "size banner"]
touches: ["epic-approval-gate", "fog-referral-gate", "backlog-stub", "initiative", "initiative-context", "stub-promotion", "planning-run-folder", "story-as-unit", "epic-target-suite", "discovery-graduation"]
last_updated_by: "#1285"
status: active
verification: verified
---

# Right-Size Gate

The epic stage sizes every planning run once, from an outline of its stories, before any part of the draft exists. Above size M, the lead chooses between one large epic and smaller stubs. That question is asked at most once in a run.

## How It Works

The gate runs in every planning mode. The stage writes an outline: each story's title, its size of S or M, and the stories it waits on. A story that would exceed M is split there. The outline is rolled up once, from the story sizes, the story count and how much the stories depend on each other.

At S or M, the full draft follows with no question. Above M, the question shows the size and the outline. Size L offers to go on or to split. A larger size offers stubs or one full epic. The split groups the outline's stories under functional goals. With two or more goals, the stubs can be filed under an initiative or flat, and the objective is always proposed for the lead to accept or decline.

Each time the approval digest is shown, the drafted stories are compared with the outline. When they roll up higher, the digest states the higher size and what raised it.

Above eight stories, a warning names the count at this question and again at the digest.

## Key Invariants

1. The outline exists before any part of the draft, and a run never sizes from an outline it did not write.
2. The question is asked once when the outline is above M and never at S or M. No later step returns to it, also when the draft grows.
3. Oversized scope becomes backlog stub issues filed on the gate's consent, not fully generated epics. Two or more stubs are filed under an initiative only when the lead accepts its proposed objective.
4. A size banner stands in the epic only when the lead went on past the question. It names the size of the filed stories, and is absent at M or smaller.
5. There is no smallest number of stories. The count alone asks no question and removes no story.

## Integration Points

- [epic-approval-gate](epic-approval-gate.md) — shows the growth notice and the count warning, where the lead can still revise.
- [fog-referral-gate](fog-referral-gate.md) — the test inside this phase that stops an underspecified intent before the outline is written.
- [backlog-stub](backlog-stub.md) — what oversized scope becomes, one stub per functional goal.
- [initiative](initiative.md) — the parent this gate offers to file the stubs under, with the objective the lead accepts or declines.
- [initiative-context](initiative-context.md) — the consent choice also shows the split reasoning, the deferred scope and the context summary, so every kept sentence was seen.
- [stub-promotion](stub-promotion.md) — a promoted stub is sized here too. Its successors get no proposed objective; under an initiative they join that same initiative.
- [planning-run-folder](planning-run-folder.md) — keeps the outline as its own file, so a resumed draft can still be compared with it.
- [story-as-unit](story-as-unit.md) — supplies the story sizes the rollup reads, and the rule that a too-large story is split.
- [discovery-graduation](discovery-graduation.md) — a finished discovery is sized here like any other run.
- [epic-target-suite](epic-target-suite.md) — two tasks check that a small epic is not padded and that this question comes exactly once.

## Decision Log

### 2026-12-31 — #1285 — Split from epic-approval-gate; one outline sizes every run

The approval gate page would have passed its own-content cap. Sizing comes before the draft and approval after it, so each half loads alone. The rules on oversized scope moved here unchanged.

The stage used to size twice: a guess before drafting, then a rollup of the drafted stories that could ask the same question again. One outline now sizes the run, so the lead decides on the stories themselves before effort goes into a draft. A stub's estimate was made without sized stories, so a promoted stub is sized too. Refuted alternative: keep the outline only in the conversation. A long run whose conversation was summarized could then not compare the draft with it.

A draft that grows is reported at the digest, because the lead can still revise there and a second question adds no choice. The comparison runs each time the digest is shown, so a resumed draft is covered. The accepted cost is that an epic above M can be filed without the question being asked. Refuted alternative: write the size banner into such an epic. The banner says the lead went on past the question, and here no such choice was made.

The stage no longer asks for three to eight stories, because that padded small epics. The count warning appears at both decisions, since a small epic and a resumed draft never meet the first. Refuted alternative: warn only the first time. The drafted set can differ from the outline.
