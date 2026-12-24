---
title: "Release Bump Check"
aliases: ["bump check", "version bump check", "Nexus-No-Bump", "bump waiver", "missing version bump", "shipped file changed without a bump"]
touches: ["release-identity", "shipped-payload", "release-changelog"]
last_updated_by: "#1085"
status: active
verification: verified
---

# Release Bump Check

The release bump check fails the test suite when a branch changes files that ship but leaves the release version as it was. A commit trailer that gives a reason waives it. It asks for the version bump directly, in place of the committed fingerprint pin that used to prompt for one.

## How It Works

The check compares the branch, including its uncommitted and untracked files, with the commit where it left the main branch. Files that ship are the component bodies, the release templates and the library source. Tests and their fixtures do not count, and neither does a dependency or build-tool change.

When a shipped file changed and the version is the same at both points, the check fails and lists every such file. The message names the two remedies: bump the version and add the changelog entry, or waive the bump. The waiver is a commit trailer, Nexus-No-Bump, followed by the reason. One such trailer on any commit of the branch waives the whole branch.

When git finds no common commit, because the main branch is missing locally or the clone is shallow, the check skips and says why.

## Key Invariants

1. A shipped change with neither a version change nor a waiver fails the suite, and the failure names each file.
2. The baseline is the commit where the branch left the main branch, never the last release tag.
3. Uncommitted and untracked files count, so the check fires before the change is committed.
4. A waiver counts only as a commit trailer with a reason; a mention in the message body waives nothing.
5. With no common commit to compare with, the check skips with its reason and never fails.
6. Any version difference passes. The check judges neither the size of the bump nor the changelog entry.

## Integration Points

- [release-identity](release-identity.md) — the single version declaration this check compares between the branch and its baseline.
- [shipped-payload](shipped-payload.md) — the stated set of files an adopter receives; a change to one of them calls for a bump.
- [release-changelog](release-changelog.md) — holds the entry the failure message asks for; its own rules check that entry, and this check does not.

## Decision Log

### 2026-12-24 — #1085 — A check asks for the bump directly, and the fingerprint pin is gone

The pin was made to catch a committed build that lagged its source. Nothing built is committed any more, and packing rebuilds first, so a stale artifact cannot ship. The pin's only remaining effect was to stop the author until they re-pinned, as a prompt for the version bump and the changelog entry. This check gives that prompt directly, and only when files that ship changed. The baseline is where the branch left the main branch. Refuted alternative: the last release tag. Tags are not cut for every release, so the tag was far behind the version and the check would always have passed. A change that no adopter sees needs no bump, and the trailer records that waiver in the open. Two signals are given up. Nothing fails when a build-tool or dependency update changes the shipped bytes, though the parity tests still check behaviour. The only evidence that two machines compute the same payload fingerprint is gone too.
