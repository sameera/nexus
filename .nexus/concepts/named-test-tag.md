---
title: "Named Test Tag"
aliases: ["named test", "epic-qualified ID", "guarantee tag", "no-test statement", "No named test", "comment-only tag"]
touches: ["guarantee-evidence", "decision-record", "unattended-epic-implementation", "test-weakening-review"]
last_updated_by: "#1272"
status: active
verification: verified
---

# Named Test Tag

A named test is linked to one decision-record guarantee by a tag in its name: the epic's issue number, a colon and the guarantee's ID. The implement command asks for at least one named test per guarantee. A guarantee the record marks as UI, I/O or timing behaviour is the exception, because a unit test checks it poorly.

## How It Works

A guarantee is marked by a "No named test" statement inside its own sentence, naming UI, I/O or timing. The lead sees it before approving the record, and the decision-record stage refuses any other value or position. Implement and analyze read the mark through the same record reader. The implement command leaves a marked guarantee out of the named-test instruction in the story session, the last story's sweep and the fix round. A language whose test names cannot hold a colon, such as Go, carries the tag in a subtest name. Analyze scans the head's test files for tags, so it finds a tag that sits only in a comment, with or without a test-run result.

## Key Invariants

1. A test whose name carries a guarantee ID without this epic's issue number, or only inside a longer token, never counts for that guarantee.
2. A tag found only in a comment never counts. The verdict names it on the guarantee's row by file and line and by its test function, with the reason, and raises no finding.
3. A marked guarantee needs no named test, and the verdict raises no finding for a missing one.
4. A record with no no-test statement still gets a named-test instruction for every guarantee.
5. A tag naming a guarantee the record does not carry, or a named test's tag missing at the head, is a low finding that never blocks and counts for no guarantee.

## Integration Points

- [guarantee-evidence](guarantee-evidence.md) — split from it; shows whether a guarantee's named test passed or failed at the head.
- [decision-record](decision-record.md) — carries the no-test statement inside a guarantee's sentence and refuses any other value or position.
- [unattended-epic-implementation](unattended-epic-implementation.md) — tells each session which guarantees get a named test and where a Go test carries its tag.
- [test-weakening-review](test-weakening-review.md) — drops this page's low missing-tag finding when it reports the same test as weakened.

## Decision Log

### 2026-12-20 — #1272 — Split from guarantee-evidence; marked guarantees need no named test

Split from guarantee-evidence when epic #1272 took that page over its word cap. On sameera/raiden, the rule of one named test per guarantee grew the test code by about half and added slow, flaky UI tests. A guarantee now carries a fixed statement in its own sentence when it is about UI, I/O or timing behaviour, so the lead approves the choice and implement and analyze read it the same way. Go tests on raiden carried their tags in comments, so the test run never counted them; a Go test now carries its tag in a subtest name, and a comment-only tag is named on its guarantee's row. Refuted alternative: a separate heading group for guarantees checked by reading. It is easy to scan, but a guarantee cannot sit under two headings, and regrouping would silently change whether a test is required.
