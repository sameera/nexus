---
title: "Mockup Renderer"
aliases: ["HTML renderer", "asset renderer", "isolated page", "sandboxed mockup", "interactive mockup", "renderer service"]
touches: ["asset-reference", "borrowed-reader-access", "non-disclosing-refusal", "cookie-carried-session"]
last_updated_by: "#1409"
status: active
verification: verified
---

# Mockup Renderer

The mockup renderer is a small service that the team hosts. It opens an HTML page from the asset store as a working page, with its scripts running, at the exact commit an issue names. The page is isolated from the renderer, so a script in it cannot use a reader's sign-in.

## How It Works

An issue links to the renderer with the page's pinned address as a parameter. The renderer splits that address into a store, a commit and a path. It checks the store against its configured list, fetches the file from the store's host, and returns it.

The response puts the page in a sandbox that allows scripts but gives the page an origin of its own. A script in the page can contact other sites. It cannot read the renderer's cookies or any answer the renderer gives.

The same handler runs as a serverless function or as a plain server on a host the team chooses. Both ways use one entry that always gives an answer. A request that cannot be read is refused, and an unexpected failure is reported without details.

## Key Invariants

1. Every page it returns is sandboxed with scripts allowed, refusal pages included.
2. Only an HTML page at a full commit identifier is served, never a branch or a short identifier.
3. Each part of the address is decoded before it is checked, and must be one plain name. An address that hides a step to another folder is refused before any fetch.
4. The store is checked against the configured list before any fetch.
5. No single request can end the service.
6. A page over the size cap is refused, even when the host did not state its size.

## Integration Points

- [asset-reference](asset-reference.md) — builds the link that brings a reader here, from the team's address template.
- [borrowed-reader-access](borrowed-reader-access.md) — decides who may see a page, by fetching it with the reader's own access.
- [non-disclosing-refusal](non-disclosing-refusal.md) — the wording of a refusal when a page is not served.
- [cookie-carried-session](cookie-carried-session.md) — why any instance can answer any reader: the service itself holds nothing between requests.

## Decision Log

### 2026-12-29 — #1409 — The renderer returns, with two faults closed

Issue artifacts cannot run a mockup's scripts, so the renderer removed in #1149 is restored. This page describes the service itself; its sign-in rules have pages of their own.

The review of the restored code found two old faults. An address could hide a step into another repository behind an escape. The store check passed, and the reader's credential then went to the other repository on the same host. Now each decoded part must be one name. Refuted alternative: check only the final request address. It lost because the refusal would come later and each caller would need its own check.

One malformed request could also stop a renderer that ran as a plain server. Both entry points now answer every request.

A known limit stays: the host serves a commit from a fork under the parent's name, so a public store can be made to show a page from a fork.
