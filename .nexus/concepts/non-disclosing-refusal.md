---
title: "Non-Disclosing Refusal"
aliases: ["refusal discloses nothing", "missing and inaccessible alike", "leaked link probing", "one refusal for both", "store not set up for rendering"]
touches: ["borrowed-reader-access", "mockup-renderer"]
last_updated_by: "#1409"
status: active
verification: verified
---

# Non-Disclosing Refusal

A mockup the renderer will not serve gets one answer, whether the file is missing or the reader simply cannot reach it. A mockup address names an owner, a repository, a commit and a path, so an answer that told those two cases apart would turn a leaked link into a way to probe what a private store contains. A store the renderer was never installed on is the one refusal told apart, because that is a fact about the store and not about the reader.

## How It Works

The store's host already conflates "no such file" and "not yours" for a private repository, so the non-disclosure is something to preserve rather than to build. Every turned-away fetch that does not begin a sign-in gets that same answer, including one made without a credential against a public store. Two refusals that differ only in wording are how they drift apart, so there is only one.

A reader with no session is sent to sign in rather than refused, and that is safe for the same reason: the answer is identical whether the file exists or not.

The store nobody finished setting up is the single exception. It concedes that the named store exists, which is a much smaller thing than a file's existence, and it is conceded because the reader has done nothing wrong while the team has. A team whose store never renders would otherwise have nothing at all to show for it.

## Key Invariants

1. A refusal any reader can reach discloses nothing about whether the named file exists.
2. Missing and inaccessible produce the same answer on every path, credentialed or not.
3. A reader with no session is sent to sign in rather than refused, at a private store and a missing file alike.
4. The store the renderer was never installed on is the only refusal told apart, and it says nothing about any reader.
5. Nothing taken from the request is echoed into a refusal page.

## Integration Points

- [borrowed-reader-access](borrowed-reader-access.md) — the fetch whose turning-away this answers, and the reason the answer cannot depend on what the reader was allowed to see.
- [mockup-renderer](mockup-renderer.md) — the service that gives these answers, and that also answers a request it cannot read.

## Decision Log

### 2026-12-29 — #1409 — One refusal for missing and inaccessible is back

The renderer was removed in #1149 and is restored, because issue artifacts cannot run a mockup's scripts. A missing page and an inaccessible page again get one answer. New refusals cover a request that cannot be read and a store that cannot be reached. Neither says anything about a file. The refuted alternative is unchanged: a separate answer for a missing file would let someone with a leaked link probe a private store. The earlier history of this concept stays on its archived page.
