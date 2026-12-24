---
title: "Shipped Payload"
aliases: ["defined payload", "payload filter", "payload fingerprint", "stated set", "empty ignore filter", "payload manifest", "what ships"]
touches: ["component-invocation-gate", "published-package", "portable-tooling", "release-gate", "authored-component-root", "release-template-lookup", "checkout-only-path-gate", "inert-declaration-removal", "release-bump-check"]
last_updated_by: "#1085"
status: active
verification: verified
---

# Shipped Payload

The payload is a stated set of files rather than whatever happens to be on disk, so nothing incidental reaches an adopter. Two clean checkouts of the same commit state the same set in the same order, whatever either machine has cached.

## How It Works

Two mechanisms answer two different questions. Which component files ship stays the structural composition check over whole subtrees. Which entries are incidental is a named denylist of categories applied during the walk. Naming categories is what lets a new file that belongs ship the moment it is written. That denylist is now empty: every category it held described a second runtime's byte-code and tests, and the payload no longer walks a tree that can contain either. The mechanism stays so the next incidental category is named where one already exists.

The set is listed in code-unit order rather than a locale-aware one, because a locale-sensitive sort would make the order a property of the machine. No fingerprint of the whole set is committed or compared. Packing rebuilds the executable and stages this set afresh, so a stale copy cannot ship. The prompt to bump the version when the set changes is the release bump check.

## Key Invariants

1. The payload contains only files stated here; ~~it contains no interpreter byte-code and no test file~~ — the tree that held them no longer ships.
2. ~~Its fingerprint is equal across two clean checkouts of the same commit, whatever either machine has cached.~~
3. ~~Ordering and hashing depend~~ Ordering depends on nothing outside the stated set — no locale, no enumeration order, no timestamps.
4. ~~Byte-code suppression is set at the single declared entry point; a direct invocation of a capability bypasses it.~~
5. A stage run against a repository writes nothing into it that the package's own removal does not account for.
6. ~~The pin has exactly two entries and is the sole pass or fail authority; the per-file manifest is diagnostic only.~~
7. ~~The pin and its manifest are written by the same step, so the two can never describe different runs.~~

## Integration Points

- [component-invocation-gate](component-invocation-gate.md) — the same stated set decides which component bodies that gate reads, so no shipped body escapes it.
- [published-package](published-package.md) — the allowlist that admits this set, and the release tree it is staged into at a fixed depth beneath the version declaration.
- [portable-tooling](portable-tooling.md) — builds the executable that ships beside this payload in the same release tree.
- [release-gate](release-gate.md) — reads what this payload carries to decide whether a shipped body's path reference still resolves after an install.
- [authored-component-root](authored-component-root.md) — the tree this payload's component half is assembled from, through the one definition that names it.
- [release-template-lookup](release-template-lookup.md) — carries the release template set beside the executable, the copy an ordinary install's template lookup answers from.
- [checkout-only-path-gate](checkout-only-path-gate.md) — this stated set decides exactly which bodies that gate scans for a checkout-only location.
- [inert-declaration-removal](inert-declaration-removal.md) — the one shape that rule spares: this filter's mechanism outlives its entries, which empty rather than stand as patterns that can never match.
- [release-bump-check](release-bump-check.md) — asks for a version bump when a file that ships changes, in place of the removed fingerprint pin.

## Decision Log


### 2026-08-27 — #252 — The payload becomes a stated set, hashed in code-unit order

The walk applied no filter, so gitignored byte-code and the toolkit's own tests rode along: the fingerprint was a property of the machine that produced it, and adopters received tests they will never run. The filter is a denylist of incidental categories rather than an allowlist of files, because a new capability module must ship the moment it is written and a new test file must never ship — naming categories gives both properties without an edit per file, while the existing structural check keeps answering the different question of what is checkout-bound. Byte-code is suppressed at the entry point rather than merely filtered, because filtering fixes the fingerprint but leaves a stage dropping cache directories into the repository it ran against. Refuted: an explicit manifest of shipped files, the most auditable definition, but it silently omits any module someone forgot to add — a failure that surfaces as a broken adopter install rather than as a red gate.

### 2026-08-27 — #250 — Reciprocal link from component-invocation-gate

Mechanical reciprocity fan-out: the component-invocation-gate page names this stated set as the definition of which bodies it reads, so a body cannot ship ungated.

### 2026-08-28 — #256 — Reciprocal link from authored-component-root

Mechanical reciprocity fan-out: the authored-component-root page names this stated set as what proves relocating the authored tree changed nothing about what ships, so the manifest is the move's regression check rather than a coincidence.

### 2026-08-28 — #258 — Reciprocal link from template-seeding and checkout-only-path-gate

Mechanical reciprocity fan-out, two edges in one entry. The template-seeding page names this stated set as what carries the template masters, which is what lets a repository outside the source tree be seeded from what it installed. The checkout-only-path-gate page names the same set as the definition of which bodies it scans, so no shipped body can name a checkout-only location ungated.

### 2026-08-31 — #354 — The second runtime's tree leaves the payload, and the filter empties without being deleted

Every entry the ignore filter carried existed to keep a second runtime's byte-code and its tests out of the payload, and the tree holding them is gone, so the entries went with it. Removing the filter, its constant and its call site outright was the viable alternative — nothing matches any more, and a mechanism with no entries reads as dead configuration. It was refuted because the payload walk would then have no stated exclusion point at all, and reinstating one when the next incidental category appears costs more than an empty list does now. The entries themselves could not stay on the same reasoning: a pattern naming an interpreter's output, in a release that carries no interpreter, reads to the next maintainer as though the payload still carried it.

### 2026-11-14 — #1028 — Reciprocal link from release-template-lookup, replacing template-seeding

Mechanical reciprocity fan-out. Template seeding was retired, so its edge is removed. The release template lookup names this stated set as the carrier of the templates an ordinary install answers from, so the edge to it takes the old one's place. The set of templates this payload carries did not change.

### 2026-12-24 — #1085 — The fingerprint pin and its per-file manifest are removed

Nothing built is committed any more, and packing rebuilds first, so a stale artifact cannot ship and the pin had nothing left to catch. The pin, its per-file manifest and the step that wrote them are gone. The new release bump check takes over the prompt to bump the version. The set of files that ships is unchanged, and its list order is still independent of the machine. The version verb still fingerprints the component files an install would place, which is a separate and narrower fingerprint. Given up with the pin: the only evidence that two machines compute the same payload fingerprint, and the comparison of the staged component files with a committed list.
