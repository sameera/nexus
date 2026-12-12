---
title: "Issue Asset Store"
aliases: ["asset store", "issue assets", "pinned asset reference", "asset size cap", "assets unsupported", "publish an asset"]
touches: []
last_updated_by: "#1149"
status: deprecated
verification: verified
---

# Issue Asset Store

A team names one repository — or one unprotected branch of one — that its filing stages publish issue graphics into. A file is published only after the reviewer approves, and the reference replacing its local path names the commit that publish created, so a later upload to the same path never changes what an earlier issue shows. A repository naming no store files exactly the bodies it filed before.

## How It Works

The store is one more key in the same settings block as the issues repository, so it inherits that block's precedence chain and workspace-wide layer with no resolution code of its own. It carries no built-in on purpose: every other absent publishing target falls back to the current repository, and a store must not, because writing files into a repository nobody nominated is a side effect the team never asked for. One step answers with a location, an unsupported verdict, or a malformed value that stops the run; no stage parses the setting or addresses the store itself.

Publication goes through the hosting platform's file-contents call rather than a clone: one commit per file, in declared order. A partial failure leaves earlier files published, unreferenced and harmless; a re-run republishes cleanly. A reference's shape follows the file's type alone — an image renders inline, every other file is a link — never the store's visibility, so a store later made private does not break the issues filed while it was public.

## Key Invariants

1. No file leaves the machine before the reviewer approves at the filing gate; a revise there leaves the store unchanged.
2. Nothing is deleted from or force-overwritten in the store, and a reference pins a commit, never a branch.
3. An absent store means unsupported with no default location, and the stage says so once rather than failing.
4. The store's visibility is read once a run, feeds only the approval digest, and never selects a reference form.
5. Every referenced asset is published before the run's first issue exists, and no local path reaches an issue body.
6. An oversize file is refused before any request leaves the machine, and two assets in one run may not share a file name.
7. The declared list is kept beside the draft, never in its frontmatter, which is filed onto the issue and scanned by the assertion.

## Integration Points

None. This page is retired, and the pages it named no longer link to it.

## Decision Log

### 2026-09-13 — #594 — Durable asset store for filed issues

Nexus files issues from the command line and the hosting platform offers no way to attach a file to an issue from there, so a diagram only reached the issue when a documentation pull request merged days later. A store the filing stages write to directly closes that gap on the day the issue is filed, and immutability comes from the commit each publish creates rather than from naming discipline, so file names need no coordination across epics. Refuted alternative: defaulting the store to the issues repository, which would need no configuration at all — it loses because the epic's premise is that the issues repository sits behind a protected branch, so the default would fail exactly the teams it was meant to serve.

### 2026-09-18 — #614 — Reciprocal link from borrowed-reader-access

Mechanical reciprocity fan-out: the renderer now reads a store as the reader who opened the mockup, so a store this concept deliberately never records the visibility of is answered for, per reader and per request, at the moment it is viewed. Nothing about publishing or about a reference's shape changed.

### 2026-11-05 — #971 — Reciprocal link from hld-build-input

Mechanical reciprocity fan-out: the unattended implement command reads a published design page back at the commit its link pins. It turns the link back into the store, commit and path by the inverse of the address a publish returns, so a change to that address fails a test. Nothing about publishing changed.

### 2026-12-11 — #1149 — Retired: issue artifacts replace the asset store

Filed issues now carry their assets as the hosting platform's own issue artifacts, described on the issue-artifact-assets page. The store, its settings keys and its size cap are removed, so a leftover store key now fails as an unknown key instead of being silently ignored. Refuted alternative: keep the store beside the artifacts for teams already using it. Two ways to carry one file would need two sets of rules, and the store's only remaining advantage, a pinned commit, is matched by the rule that an artifact is never edited or deleted.
