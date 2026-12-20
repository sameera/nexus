---
title: "Implement Fix Loop"
aliases: ["implement-epic fix loop", "implement fix loop", "analyze and fix rounds", "implement ready rule", "scoped analyze round"]
touches: ["unattended-epic-implementation", "pr-verdict-answers", "published-verdict-selection", "retroactive-implementation", "harness-model-selection", "guarantee-evidence", "implement-fix-round", "implement-suite-retry", "test-run-command"]
last_updated_by: "#1257"
status: active
verification: verified
---

# Implement Fix Loop

After the unattended implement command opens its draft pull request, it repeats analyze and fix rounds until no Critical or High item is open. It then marks the pull request ready. Each round reads its open items from the newest trusted verdict on the pull request.

## How It Works

Before each round's analyze, the command runs the declared test suite at the head under the suite retry rule. Three failures stop the run and leave the pull request a draft. Each round runs analyze against the pull request and publishes a verdict. The command reads the open items from the newest trusted verdict. A fix agent then works only the Critical and High items; Medium items stay on the verdict for the lead. The command posts an answer only when a person's earlier text implies it. Analyze gets no model from the command. A re-run reuses the open pull request. Its first round runs analyze in the scoped mode when a trusted verdict is already on the pull request, and a full analyze when there is none; every round after a fix round is scoped, and a revised record still makes analyze judge in full. An item that already has a trusted answer line on the pull request counts as answered, whoever wrote it, and gets no posted answer. The round cap and the progress tracking start fresh on each run.

## Key Invariants

1. Low items are never fixed.
2. Progress is a change in the set of open Critical and High item IDs. A round that leaves the set unchanged, the round cap, or an analyze run with no verdict stops the run.
3. Only the command posts answers, only from text written before the run, and each names its source. An answer line or a test-run result that appears during an agent stage, every story session included, stops the run.
4. The pull request is marked ready only on a trusted verdict for its current head with no Critical or High item open, and a passing test-run result for that same head.

## Integration Points

- [unattended-epic-implementation](unattended-epic-implementation.md) — the command that opens the draft pull request these rounds run on.
- [pr-verdict-answers](pr-verdict-answers.md) — supplies the item IDs the loop tracks and the answer lines the command posts.
- [published-verdict-selection](published-verdict-selection.md) — picks the newest trusted verdict every round reads.
- [retroactive-implementation](retroactive-implementation.md) — files and approves an as-built record before the first round, so every round checks against an approved record.
- [harness-model-selection](harness-model-selection.md) — supplies the planning model each fix round runs on.
- [guarantee-evidence](guarantee-evidence.md) — the test-run result each round needs for its head, and the passing run the ready rule requires.
- [implement-fix-round](implement-fix-round.md) — what one fix round does with the work list this loop gives it, and the escalations that stop the loop.
- [implement-suite-retry](implement-suite-retry.md) — the head wait and the retried suite run before each round's analyze.
- [test-run-command](test-run-command.md) — produces the test-run result each round posts for its head.

## Decision Log

### 2026-11-05 — #971 — Split from unattended-epic-implementation

The unattended-epic-implementation page went over its word cap when epic #971 added a preflight refusal for an unreadable high-level design page. The analyze and fix rounds moved here. A task that changes how a round reads the verdict, fixes items or posts answers does not need the preflight. A task that changes the preflight or the implementation agent's instructions does not need the rounds. The loop's behaviour did not change. Epic #971 kept the fix agent's instructions as they were, so a high-level design page never reaches a fix round.

### 2026-11-22 — #991 — A re-run resumes the rounds on the open pull request

A re-run of the implement command reuses the open draft pull request and starts the rounds with a full analyze. An earlier verdict is never reused, because the usual reason to re-run after a stop is a revised record, and a verdict stamped with the old record does not judge the head against the new one. A trusted answer already on the pull request counts as answered, so the command posts no answer twice. The draft pull request now exists while the build agent works, so the answer-line check covers the build stage too. Refuted alternative: skip the first analyze when the newest trusted verdict is already for the current head. That saves one analyze run per resume, but it would ignore a record revised since that verdict until the next round.

### 2026-11-22 — #1041 — Fix rounds run on the configured implementing model

A resolved implementing model now runs each fix round as well as the build, because a team that sets one expects it on every stage that writes code. Analyze is a review stage and gets no model from the command. A retroactive run files its as-built record before the first round, so the rounds run unchanged against an approved record. This entry also records the reciprocal links from retroactive-implementation and harness-model-selection. Refuted alternative: apply the implementing model only in retroactive runs. It leaves ordinary runs untouched. It lost because a configured model would then be silently ignored in ordinary runs.

### 2026-11-29 — #1087 — The ready rule needs a passing test run for the verdict's head

Every fix round moves the head, so the command now runs the suite before each round's analyze, and the pull request is marked ready only when a passing result exists for the newest verdict's head. The command compares that head with the head of the passing run it just posted itself, because only the command posts a result during a run. A test-run result that appears during an agent stage stops the run, as an answer line already does, so an agent cannot post its own pass. This entry also records the new link to guarantee-evidence. Refuted alternative: read the newest trusted result comment again before the ready step. That adds a read that can only return what the command itself posted.

### 2026-11-29 — #1099 — Fix rounds run on the planning model

Each fix round now runs on the planning model instead of the implementing model, because a fix round judges what an analyze item asks and whether a fix would contradict the record. A weaker fixer that misreads an item spends rounds against the cap. Every fix prompt also receives the resolved epic's location and the record number from the preflight, so no fix session resolves the epic itself. The answer-line and test-run stop now covers every story session, since the single build stage was replaced by one session per story. This reverses the #1041 entry on this page. Refuted alternative: keep fix rounds on the implementing model, as #1041 decided. It is cheaper per round, and it lost for the reason above.

### 2026-12-11 — #1151 — Scoped analyze, a ready rule at analyze's gate, a head wait, and the fix round moves to its own page

On epic #263 in another repository the command took three runs and eight agent sessions and did not finish. Four changes on this page answer that. First, every analyze round is scoped once a trusted verdict is on the pull request. A full second analyze had drawn seven new items, four of them from files the fix did not touch, and the progress check passed because the set of open IDs had changed. This reverses the 2026-11-22 #991 entry on this page, which started every re-run with a full analyze because the record may have been revised. The scoped mode already judges in full when the record was revised, so that reason no longer holds. A defect that an earlier verdict missed in an unchanged file now stays missed until a full run. Refuted alternative: keep the always-full analyze that #991 decided. Second, the loop ends where analyze's own gate ends. Medium items start no fix round and stay on the verdict, and the finished status names them for the lead. A Medium item had drawn a fix round on a verdict that was already clear to merge. Refuted alternative: keep Medium items in the loop. It gives a cleaner pull request with no lead step. It lost because it spends rounds and risk on items the gate does not block. Third, the command waits up to 180 seconds, reading the head every 5 seconds, for the platform to report the pushed commit as the head before each test run. The test run had refused on a head that was only out of date. Refuted alternative: retry the test run when it refuses on a head mismatch. It lost because a real mismatch, such as a wrong checkout, would hide behind the retries. Fourth, the command passes the scoped mode whenever the trusted verdict carries judgments, which replaces the separate rule for a round after posted answers. A verdict without judgments would leave a scoped round nothing to carry. Refuted alternative: scope only after a fix round and on a re-run, and keep the answers rule as a second path.

The record's rewrites took this page over its word cap, so the fix round's own rules moved to the implement-fix-round page: what the fix agent reads, how it sorts items, what an escalation is, and the model the round runs on. The old first invariant moved there with its new wording, and so did the sentence that a fix which would contradict the record or need a choice between designs stops the run. The head-wait rule took the first invariant's place. A task that changes the fix agent's instructions does not need the ready rule or the analyze scope. A task that changes when the loop ends does not need the fix agent's reading rules. The "fix round" alias now finds that page.

### 2026-12-19 — #1257 — A failing suite before an analyze round is run again, and only the last attempt is posted

A test that failed once stopped the loop, although the next run would have passed. The command now runs a failing suite again at the same head, at most twice, and posts one test-run result per round, from the last attempt. Analyze reads the newest result for the head, and the last attempt decides whether the run goes on. A test that failed in all three attempts also failed in the last one, so a real failure still reaches the pull request. A head mismatch is still not retried, for the reason the #1151 entry on this page gives. Refuted alternative: post every attempt. The pull request would keep a lasting record of each flake. It lost because it adds up to three comments per round and could date a failing guarantee from a failure that a later attempt excused.

The record's rewrite took this page over its word cap, so the head wait and the retried suite run moved to the implement-suite-retry page, with the old first invariant and the "head wait" alias. A task that changes how a suite run is retried or when the head counts as pushed does not need the rounds, and a task that changes the rounds or the ready rule does not need the retry rule. This entry also records the new links to implement-suite-retry and test-run-command.
