---
title: "Borrowed Reader Access"
aliases: ["reader's own access", "access equivalence", "read the store as the reader", "discovered visibility", "no access rule of its own"]
touches: ["cookie-carried-session", "non-disclosing-refusal", "issue-asset-store", "mockup-renderer"]
last_updated_by: "#1409"
status: active
verification: verified
---

# Borrowed Reader Access

The renderer answers no question about who may see a mockup. It fetches the file under the reader's own credential, so what a reader can open in the store is exactly what they can open rendered. Nobody is ever granted access to a mockup, because they were already granted it when they were granted the repository.

## How It Works

The renderer holds no statement of which stores are private. It attempts the fetch first every time: without a credential when the reader has no session, and under the reader's own credential when they have one. The store host's refusal of an uncredentialed request is the only signal that this reader needs to sign in. A public store therefore never starts a sign-in, and a store made private later needs no reconfiguration. One request begins at most one sign-in, so a request that already carried a session and is still refused is refused finally and no loop between the renderer and the host is possible.

The configured list of stores the renderer will serve stays, and it is checked before every fetch, credentialed ones included. It bounds which stores the renderer acts on and answers nothing about any reader. Without it, a renderer holding a reader's credential would be a general way to read any private repository that reader can reach, at an address the team trusts.

## Key Invariants

1. Every decision about whether a reader may see a mockup comes from the store's host, for that reader on that request.
2. No access answer is recorded or cached, and the renderer holds no configured statement of any store's visibility.
3. One request performs at most one sign-in redirect; a request that already carried a session and is still refused is refused finally.
4. The configured store list is checked before every fetch; it bounds stores, never readers.
5. A response produced on a request that carried a usable session is marked as not to be stored, even when the store turns out to be public.
6. A reader's credential is spent only against the one configured store the request names.
7. A credential is never written into a response body, a redirect address, a query value, a refusal page or a log line.

## Integration Points

- [cookie-carried-session](cookie-carried-session.md) — where the borrowed credential lives between requests, and the only place it lives.
- [non-disclosing-refusal](non-disclosing-refusal.md) — the answer given when the borrow fails, which must not say whether the file exists.
- [issue-asset-store](issue-asset-store.md) — the store being read; its references ignore visibility on purpose, and visibility is answered here instead, per reader and per request.
- [mockup-renderer](mockup-renderer.md) — the service that makes this fetch and returns the page.

## Decision Log

### 2026-12-29 — #1409 — The renderer reads the store as the reader again

The renderer was removed in #1149 and is restored, because issue artifacts cannot run a mockup's scripts. It reads the store as before, with the reader's own access and no access rule of its own. The list of stores now holds for every address, because an address that hides a step into another repository is refused before the fetch. Refuted alternative: rely on the platform's own access check for issue artifacts, which needs no service. It lost because those artifacts lose their scripts. The earlier history of this concept stays on its archived page.
