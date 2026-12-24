---
title: "Release Identity"
aliases: ["release version", "one version identity", "version verb", "single version declaration", "no per-repository version pin"]
touches: ["portable-tooling", "verb-reachability", "toolkit-location", "writer-stamp", "environment-guard", "release-changelog", "published-package", "install-location", "inert-declaration-removal", "update-notice", "release-bump-check"]
last_updated_by: "#1085"
status: active
verification: verified
---

# Release Identity

One semantic version identifies the whole release — the executable and the component payload together — because they ship as one artifact and cannot be at different versions. That version is declared exactly once, in the release's own package manifest, and one verb reports it alongside the payload fingerprint and the resolved install location.

## How It Works

The declaration is the `version` of the package manifest at the release root. No part carries a version literal, nor is generated at build time: one shared reader walks up from its own position until that manifest appears. Matching on the name passes the workspace members' manifests, pinned at a placeholder they never publish. The walk serves both postures without a build step — in a checkout it lands on the repository root, in a distributable on the installed package root, with neither layout written down.

A verb reports the release as one object on standard output: the version, the payload's fingerprint, and the resolved install location. The departed runtime's key was dropped, not nulled. The payload it fingerprints is the one that would actually be installed, not a committed pin that does not travel with the release. Because this is the verb a user runs when something is already broken, an environment it cannot resolve is reported as unresolved and the verb still succeeds.

A release-time check compares it against the newest changelog entry and the tag, naming any divergence.

An unresolved declaration reads as absent, never a default: a reader knows how to treat an absent version, and a fabricated one asserts something untrue.

## Key Invariants

1. One version covers the executable and the component payload together; no part carries a version of its own.
2. The version is declared exactly once, as the published manifest's `version`; the newest changelog entry and the release tag must both name it.
3. One shared reader every part depends on walks up from its own position to that declaration, so they cannot disagree and no layout is recorded.
4. An unresolved version is reported as absent, never as a guessed or default value.
5. The version verb reports the payload that would actually be installed, not a committed fingerprint pin.
6. The version verb still reports and still succeeds when part of the environment cannot be resolved.
7. No adopter repository carries a Nexus version pin of its own.

## Integration Points

- [portable-tooling](portable-tooling.md) — the one distributable this version identifies, whose vendored payload the verb fingerprints.
- [verb-reachability](verb-reachability.md) — the one registry this reporting verb is declared in, under the one-JSON-object verb contract it inherits.
- [toolkit-location](toolkit-location.md) — the same self-locating rule, applied to the declaration rather than the entry point: walk up from your own position, assume no layout.
- [writer-stamp](writer-stamp.md) — the identity a stamp records; an unresolved version is what makes a writer unknown rather than wrong.
- [environment-guard](environment-guard.md) — fires on defects rather than on any difference between two versions, having shed the runtime resolution the two once shared.
- [release-changelog](release-changelog.md) — its newest entry names this version, and carries in words the breaking-change signal a below-1.0 number cannot.
- [published-package](published-package.md) — the package whose staged layout puts every published part at a fixed depth beneath this one declaration.
- [install-location](install-location.md) — the account-scoped location this read-out reports beside the release, naming which content is present and, when it holds pointers, the checkout they resolve into.
- [inert-declaration-removal](inert-declaration-removal.md) — why the departed runtime's key was dropped from this read-out rather than retained with an empty value.
- [update-notice](update-notice.md) — compares the version read here with the latest published release; the version verb makes no check of its own.
- [release-bump-check](release-bump-check.md) — fails the suite when files that ship changed and this version did not.

## Decision Log


### 2026-08-26 — #251 — One declaration at the release root, found by walking up

The release's version is declared in a single file at the release root and reached by walking up from each toolkit's own file position. One declaration serves the source checkout and the distributable with no build step and no second copy to keep in step, which is exactly what "neither half carries a version of its own" asks for. The verb fingerprints the vendored payload when it exists and the live component tree otherwise, so both postures report the components that would actually be installed. An unresolved version is absent rather than a default, because a fabricated version in a stamp is worse than a missing one. Refuted: declaring the version in the package manifest and inlining it at build time — the Python half cannot read a bundler define, and a walk-up for a manifest has to match on package name, which writes the layout down twice; and reading the committed fingerprint pin, which does not travel with the distributable and so reports nothing in the posture that matters most.

### 2026-08-27 — #252 — Four declarations, one check, and a number that stops signalling breakage

A release now has four places that name its version, so agreement between them became something to check rather than to assume: the check compares all four against the one declaration and names each divergence, which is what an author needs on release day rather than a single pass or fail. Releases stay below 1.0 while the package shape, the install surface and the invocation contract are still moving, and the cost of that is explicit — a minor bump may break a pipeline, so the signal moves into the changelog's words rather than disappearing. Refuted: cutting the first published version at 1.0, which gives adopters the strongest contract from day one but commits to compatibility guarantees before the invocation contract and the install verbs have shipped.

### 2026-08-28 — #256 — Reciprocal link from install-location

Mechanical reciprocity fan-out: the install-location page names this read-out as where an owner learns which content is present, so the release report and the account's component set are reachable from each other.

### 2026-08-28 — #351 — One shared reader, placed as a leaf, so the two names cannot disagree

The version reader lived inside the part that also builds the release and runs the build gates. When the second toolkit became a library in the same workspace, reaching into that part would have made it both depend on and be depended on by the toolkit — a cycle — so the reader was relocated into a leaf both bundles depend on. That placement is also what makes both names report the same value by construction rather than by agreement: there is one reader, not two walks that happen to land on the same file. **Refuted alternative:** give the toolkit its own version reader — cheap and cycle-free, but it recreates the exact duplication the single version declaration exists to prevent, in the one place where a divergence stays invisible until someone reads a stale stamp.

### 2026-08-31 — #354 — One reporting verb survives untouched, and the departed runtime's key is dropped rather than nulled

Two capabilities reported release identity, one on each of two names. The wider one — carrying the payload fingerprint and the install location beside the version — was carried across untouched and the narrower one was never folded, so exactly one name reports identity at the fold rather than only after the withdrawal. Folding the narrower capability under a distinct verb so both survived was the viable alternative, and it was refuted for creating a second surface with no reader at the moment the release was deleting surfaces for that reason. One behaviour was deliberately not retained: the narrower capability answered a help flag with its usage and exit zero, while the surviving verb treats any argument as a usage error — adding per-verb help here would be new surface, not preserved surface. The key naming the departed runtime was dropped rather than reported as an empty value, because a consumer reading it would go on treating its presence as meaningful.

### 2026-09-05 — manual — The manifest is the declaration, and the walk matches on the package name

The separate version file was deleted and the published manifest's own `version` became the one declaration, reversing #251. Two of that entry's grounds are gone: the second runtime that could not read a bundler define was deleted with the other half of the release, and nothing here is inlined at build time — the walk still resolves at run time, so the build-free property #251 was protecting is untouched. What remains is the cost that entry named: a walk for a manifest has to match on the package name, because a workspace member's own manifest sits between a reader and the root. That name is now written in the reader as well as in the manifest it looks for. The trade is one name against one file, and the file was the half that could drift — a maintainer who bumped the manifest, as a maintainer reasonably does, shipped an executable still reporting the old version, with nothing failing until someone read a stale writer stamp. **Refuted alternative:** keeping both and pinning them to each other with a conformance test, which is cheaper and catches the drift, but leaves two places to edit for one release and makes the manifest — the surface every adopter and tool already reads as authoritative — the copy rather than the source.

### 2026-12-12 — #1162 — Reciprocal link from update-notice

Mechanical reciprocity fan-out: the update notice compares the version this page declares with the latest published one, and an absent version means no check.

### 2026-12-24 — #1085 — Reciprocal link from release-bump-check

Mechanical reciprocity fan-out: release-bump-check compares this page's version declaration between a branch and its baseline. Nothing this page already asserted has changed.
