---
title: "Clean Body Assertion"
aliases: ["clean body assertion", "drafting-time token", "placeholder leak", "assertion mode", "surviving token", "observation marker"]
touches: ["derived-filing-body", "owner-applied-amendment", "epic-draft-filing"]
last_updated_by: "#1309"
status: active
verification: verified
---

# Clean Body Assertion

The clean-body assertion checks a text before it reaches the tracker and fails when a drafting-time token survived in it. Four things exist only while a draft is being written: the provenance label, the epic's ordering block, the template placeholder, and the marker a gate puts beside an advisory observation. None of them is a durable reader's to read.

## How It Works

The assertion reads one body and reports every surviving token. It runs as part of deriving a filing body, and also on its own over a text that was made some other way, such as an edited issue text. A surviving placeholder is a question nobody answered, and a surviving observation marker is a verdict the body was never meant to state. Both are reported for a human to resolve rather than deleted.

A story body transcribed out of an already-asserted epic body is still a copy, so it is asserted too. A declared local asset path is not a drafting-time token and passes.

## Key Invariants

1. A surviving drafting-time token of any kind fails the run before any issue is created or updated.
2. A surviving placeholder or observation marker is reported for a human, never deleted.
3. The observation marker is matched by name rather than by syntax, as one named sentinel, so a body's own callouts are never mistaken for leaks.
4. Every body that reaches the tracker is asserted on its own terms, including one transcribed from a body already asserted.

## Integration Points

- [derived-filing-body](derived-filing-body.md) — derives the body this checks, in the same command; this page was split from it.
- [owner-applied-amendment](owner-applied-amendment.md) — asserts each edited issue text for drafting-time marks before sending it, and skips an issue that fails.
- [epic-draft-filing](epic-draft-filing.md) — runs this check over the epic body and every story body, and names the body and line that failed.

## Decision Log

### 2026-12-28 — #1309 — Split from derived-filing-body

The page passed its own-content cap when the filing command's approved wording was added. The assertion loads on its own, because the record checkpoint's apply command asserts an edited issue text and never derives a body. The rules moved without change. Refuted alternative: shorten still-true rules to fit, which would lose the reason the observation marker is matched by name.
