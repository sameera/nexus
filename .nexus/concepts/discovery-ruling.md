---
title: "Discovery Ruling"
aliases: ["early-end ruling", "ruled ticket", "rule out", "cut-off set", "ending a line early"]
touches: ["pre-epic-discovery", "discovery-graph", "discovery-graduation"]
last_updated_by: "#1111"
status: active
verification: verified
---

# Discovery Ruling

A ruling lets the lead end a line of decisions early in a discovery by declaring a claimable ticket beyond the destination. The ruled ticket and every ticket that only it leads to are marked ruled in one commit. Promotion never copies a ruled ticket into anything it files.

## How It Works

The lead enters a ruling through the free-text answer to the resume choice, or, when only one ticket is claimable and no choice is shown, in the resume arguments. A ruling is an ordinary resolution with a ruled mark: the status stays resolved, the lead's reason is the Why, and the decision says the ticket is beyond the destination. Before committing, the session shows the cut-off tickets by number and title so the lead can correct them. Each cut-off ticket gets the mark, names the ruling ticket as its reason, and adds one index line prefixed as ruled. Cut-off fog entries move to out of scope. At promotion, ruled tickets count as resolved for the finished check but appear only as deferred text at the gate. A discovery whose tickets are all ruled has nothing to promote and is sent to close.

## Key Invariants

1. Only a claimable ticket can be ruled.
2. A ruling and its cut-off set commit together as the session's one decision.
3. A ruled ticket keeps the resolved status; the mark alone tells it apart.
4. No ruled resolution is copied into a stub body, a stub gist comment or an epic gist comment.

## Integration Points

- [pre-epic-discovery](pre-epic-discovery.md) — the resume session in which a ruling is the one decision it commits.
- [discovery-graph](discovery-graph.md) — draws ruled tickets struck through, and carries the choice where the ruling is entered.
- [discovery-graduation](discovery-graduation.md) — skips ruled tickets when copying decisions onto filed issues, and refuses an all-ruled discovery.

## Decision Log

### 2026-12-03 — #1111 — The lead ends a line of decisions with one ruling

Ending a line in one session is the purpose of the change, so the ruling and its computed cut-off set commit as one decision; committing the cascade separately would leave the store inconsistent between commits. A mark on an ordinary resolution keeps every reader that keys on resolved or open correct unchanged. The ruling is entered through answers the session already asks for, so it adds no question to any resume. Refuted alternative: a third ticket status, which promotion could never mistake for a decision; it lost because it touches the claim, close and promotion rules and every older reader to say what one field already says. Refuted alternative: a second question after every pick, offering to work or rule the ticket, which is easier to discover; it lost because it adds a question to every resume.
