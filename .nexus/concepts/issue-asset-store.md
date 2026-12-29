---
title: "Issue Asset Store"
aliases: ["asset store", "issue assets", "asset size cap", "assets unsupported", "publish an asset", "publish before filing"]
touches: ["publishing-config-resolution", "settings-key-catalogue", "epic-approval-gate", "decision-record", "epic-draft-filing", "filing-repeat", "asset-reference", "borrowed-reader-access", "hld-build-input", "epic-regression-suite"]
last_updated_by: "#1409"
status: active
verification: verified
---

# Issue Asset Store

A team names one repository, or one unprotected branch of one, that its filing stages publish issue graphics and mockups into. A file is published only after the reviewer approves. Its reference names the commit that the publish created, so a later upload to the same path never changes what an earlier issue shows.

## How It Works

The store is a key in the settings block that names the issues repository, so a hub can declare it for every member. It has no built-in value, because a team must choose where files are written. With no store, assets are unsupported: the stage says so once and files the issues without them. A malformed value stops the run.

A publish is one call to the hosting platform's file-contents interface and makes one commit per file. It needs no clone. The epic filing command and the decision-record stage run every check they can before the publish, so a refused draft leaves nothing in the store. The design-page stage publishes its page here too, and names it in a comment on the record.

When a filing is repeated, only a file that is missing or was edited is published. An issue filed before its assets were published is read, and a declared local path still in it is replaced.

The store's visibility is read once, at intake, and shown to the approver.

## Key Invariants

1. No file leaves the machine before the reviewer approves at the filing gate.
2. Nothing is deleted from or force-overwritten in the store, and a reference names a commit, never a branch.
3. A missing store means assets are unsupported. There is no default location and no fallback to issue artifacts.
4. Every asset that an epic or story body names is published before the run creates its first issue.
5. A failed publish means that no issue is created.
6. A file over the size cap is refused before any request, and two assets in one run may not share a file name.

## Integration Points

- [publishing-config-resolution](publishing-config-resolution.md) — the chain the store, its size cap and the renderer address resolve through, hub layer included.
- [settings-key-catalogue](settings-key-catalogue.md) — declares the three keys once; the store and the renderer address have no built-in, and the size cap has one.
- [epic-approval-gate](epic-approval-gate.md) — its digest names the store, its visibility and the form HTML links will take; approval there permits the publish.
- [decision-record](decision-record.md) — publishes after its checkpoint and its two text checks, so the filed and hashed body already holds the references.
- [epic-draft-filing](epic-draft-filing.md) — checks a draft's declared assets, then publishes them before it creates the first issue.
- [filing-repeat](filing-repeat.md) — keeps what was published, so a repeat publishes only what is missing or was edited.
- [asset-reference](asset-reference.md) — decides what replaces the local path once a file is published.
- [borrowed-reader-access](borrowed-reader-access.md) — a private store's mockups are read with each reader's own access when they are opened.
- [hld-build-input](hld-build-input.md) — reads a design page from the store at the commit its link names, under the lead's own login.
- [epic-regression-suite](epic-regression-suite.md) — one task checks the disclosure before approval and that every publish comes before the first create.

## Decision Log

### 2026-12-29 — #1409 — The asset store is back in place of issue artifacts

Issue artifacts replaced the store in #1149. The hosting platform removes scripts from an HTML artifact, so interactive mockups did not work. The store and the renderer are therefore restored, and the earlier history of this concept stays on its archived page.

Publishing now belongs to the epic filing command, because that command does the filing. All checks run first, and then every asset is published before the first issue exists. Refuted alternative: publish first and check afterwards. It lost because a refused draft would leave files in a store that is never cleaned. The command does not read the store's visibility. Refuted alternative: read it again at filing, which changes nothing after approval.

The release is a major version, because a team that used assets without a store must now declare one. Refuted alternative: a minor version, which would hide that a working pipeline breaks.
