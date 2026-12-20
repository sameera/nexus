---
title: "Test Weakening Review"
aliases: ["weakening review", "weakened test", "suite weakening", "test-fit reviewer"]
touches: ["guarantee-evidence", "conformance-gate", "answer-recording-run", "implement-fix-round", "named-test-tag"]
last_updated_by: "#1272"
status: active
verification: verified
---

# Test Weakening Review

The weakening review reports every existing test a pull request weakened or deleted against the base, and every change that weakens how the suite runs. Nexus ranks each report high, so it blocks the pull request until it is fixed or answered. The review works from the diff and needs no test-run result.

## How It Works

During analyze, a fresh-context reviewer compares the base and the head. It reads every existing test in a changed test file, whether or not the test carries a guarantee tag. It reads every changed file for a change to how the suite runs, such as a clock pinned for every test. It gets the record's guarantees and decisions, so a test change a decision calls for is not reported.

The review runs on every full analyze of a pull request. On an answer run whose head moved, it runs again when the pull request's own changed files differ since the earlier verdict's head. A trunk merge or a rebase alone does not rerun it, unless the earlier verdict has no review or records it as skipped.

Nexus, not the analyze model, ranks each report high. It anchors each item by its kind, its file and, for a weakened test, the test's full name.

## Key Invariants

1. Every reported weakened test and suite weakening is a high finding. The analyze model never sets its severity.
2. A rerun of the review gives the same item the same ID, and the item keeps its answer.
3. When a weakened-test finding names a test whose tag is missing at the head in the same file, the verdict keeps only the high finding and drops the low missing-tag finding.
4. An answer with a reason on the pull request stops a weakening finding from blocking, as it does for any high finding.
5. A new verdict always records the review's two lists, even when both are empty, and whether the review ran, was skipped or was reused.
6. A weakening finding counts for no guarantee.

## Integration Points

- [guarantee-evidence](guarantee-evidence.md) — split from it; that page states the test results this review never changes.
- [conformance-gate](conformance-gate.md) — runs this review in its test check and publishes its findings in the verdict.
- [answer-recording-run](answer-recording-run.md) — reruns this review on a moved head, or records it as skipped on an unchanged one.
- [implement-fix-round](implement-fix-round.md) — fixes each open weakening finding, because it is high.
- [named-test-tag](named-test-tag.md) — its low missing-tag finding is dropped when this review reports the same test as weakened.

## Decision Log

### 2026-12-20 — #1272 — Split from guarantee-evidence; weakened tests now block

Split from guarantee-evidence when epic #1272 took that page over its word cap. On sameera/raiden the review caught three real weakened tests, but the analyze model ranked them low, so no fix round acted on them. Nexus now ranks every report high, because high is the only level that starts a fix round, and a severity set by Nexus can be tested. The review covers every changed test, tagged or not, because most existing tests carry no tag. It always records its lists, so a skipped review cannot pass as a clean one. The trade-off: a legitimate test change the reviewer misreads now costs a fix round or an answer. Refuted alternative: change only the analyze instruction from low to high. It is the smallest change, but the fix loop would rest on a model choice with no test of the outcome.
