---
title: "Cookie-Carried Session"
aliases: ["sealed session", "no session store", "session lives in the browser", "reader session", "sealing key"]
touches: ["borrowed-reader-access", "navigation-marked-credential", "rebuilt-return-address", "mockup-renderer"]
last_updated_by: "#1409"
status: active
verification: verified
---

# Cookie-Carried Session

The reader's credential is sealed into a cookie in the reader's own browser and kept nowhere else. The renderer holds nothing between requests, so a fresh instance with no history answers a returning reader exactly as the instance that signed them in would. The accepted price is that no single session can be ended.

## How It Works

The session value is sealed with authenticated encryption under a key the environment hands the instance when it starts. An instance given no key, or one of the wrong size, refuses to start rather than sealing sessions under a weak one. An altered or foreign value simply opens as nothing, so it is not a session.

The browser enforces the cookie's own protections, because the cookie's name carries the prefix under which a browser accepts a cookie only when it is secure, path-wide and bound to the one host that set it. No build or environment setting can turn one of those off. The cookie is sent on a top-level navigation from another site, because a mockup link is clicked from an issue page and the stricter setting would sign the reader in again on every link. It is not sent on a background request from another site.

The credential carries its own end. The session's life is taken from the life the host gave the credential, so the renderer states no expiry of its own.

## Key Invariants

1. No session state is held anywhere but in the reader's own cookie.
2. A fresh instance with no history answers a returning reader identically.
3. The sealing key is required at start and has no built-in value; a missing or wrong-sized key refuses the start.
4. The cookie is not readable by script, travels only over a secure connection, and is bound to the host that set it.
5. The cookie arrives on a cross-site top-level navigation and not on a cross-site background request.
6. The session's life is never longer than the life the credential itself was given.
7. No single session can be ended; rotating the sealing key ends every session at once and is the only revocation there is.

## Integration Points

- [borrowed-reader-access](borrowed-reader-access.md) — the credential this session carries, and the fetch it is spent on.
- [navigation-marked-credential](navigation-marked-credential.md) — the condition under which the cookie is read at all; on any other request it is treated as absent.
- [rebuilt-return-address](rebuilt-return-address.md) — the second, short-lived cookie of the same shape, which carries a sign-in in progress.
- [mockup-renderer](mockup-renderer.md) — the service whose instances hold nothing because the session travels with the request.

## Decision Log

### 2026-12-29 — #1409 — The sealed session is back with the renderer

The renderer was removed in #1149 and is restored, because issue artifacts cannot run a mockup's scripts. The session works as before: the credential is sealed in the reader's own cookie and no server-side store exists. The refuted alternative is unchanged: a session store outside the service could end a single session, but it adds infrastructure to provision and repair. The earlier history of this concept stays on its archived page.
