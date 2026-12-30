---
title: "Issue Artifact Assets"
aliases: ["issue artifacts", "issue assets", "attach assets", "artifact address", "assets attach", "native issue artifacts"]
touches: []
last_updated_by: "#1409"
status: deprecated
verification: verified
---

# Issue Artifact Assets

A filing stage carries a local file, such as a diagram, a screen mockup or a design page, onto the issue it files as one of the hosting platform's own issue artifacts. There is no store to configure and no renderer to host. An artifact is read with each reader's own access to the issue, and an HTML artifact opens as a page.

## How It Works

An artifact can only be created on an issue that already exists. So a stage files the issue with each asset named by its local path, then attaches the assets. Attaching creates every artifact first and then edits the body once, replacing each declared path with the artifact's address. The address is looked up from the issue's list of artifacts, because the platform does not document what creating one prints. An artifact address is a page, not an image source, so an inline image becomes a plain link, and a bare path becomes a link named after the file.

The epic stage attaches after approval, once its issues exist. The decision-record stage attaches while the record is still open, so the body approved and hashed at close already carries the artifact addresses. The design-page stage adds its page as an artifact on the record and changes no body at all.

## Key Invariants

1. Every artifact is created before the body is edited, and a failure leaves the body exactly as filed.
2. A re-run reuses an artifact only when its name and its content both match the local file; a revised file gets a new artifact.
3. Nexus never edits or deletes an artifact, so a link in a superseded body still shows what its approver saw.
4. A body is edited at most once per attach, and only a declared path matched exactly as a whole token is replaced.
5. A record body is never changed after approval by attaching, so its stamped hash stays valid.
6. A file kind an artifact cannot carry is refused before any draft is written.

## Integration Points

None. This page is retired, and the pages it named no longer link to it.

## Decision Log

### 2026-12-11 — #1149 — Filed issues carry assets as native issue artifacts

Issue artifacts live with the issue, so there is no store, renderer, sign-in or size cap to deploy and run, and access is the issue's own. The decision-record stage attaches before approval so the approver sees real links and the record body does not change after approval, which keeps its hash stable. A re-run reuses an artifact only on a name and content match, so it neither duplicates an artifact nor reuses one whose content differs. Refuted alternative: keep the asset store and its renderer. They worked, but every team had to nominate a repository, host a renderer and manage sign-in, and the platform now offers attachment directly.

### 2026-12-24 — #1291 — Reciprocal link from epic-regression-suite

Mechanical reciprocity fan-out. One regression task declares an asset. It checks that the stage named the file and said who can see it by the approval question, and that each attach follows the create of its issue. Nothing about this page's own behaviour changed.

### 2026-12-28 — #1309 — Reciprocal link from epic-draft-filing

Mechanical reciprocity fan-out. The epic-draft-filing page names this page because it attaches a draft's declared assets, and counts one attached only when the body no longer holds its local path. Nothing this page already states has changed.

### 2026-12-29 — #1409 — Retired: the asset store and the renderer replace issue artifacts

The hosting platform removes scripts from an HTML artifact, so interactive mockups did not work. Filed issues carry their assets through the asset store again, described on the issue-asset-store page. No command creates an artifact any more. The implement command still reads a design page that an earlier release posted as an artifact. Refuted alternative: ask leads to publish those pages again, which is work that reading the old links avoids.
