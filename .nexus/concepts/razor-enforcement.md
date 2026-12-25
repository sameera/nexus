---
title: "Rule Set Enforcement"
aliases: ["normative home", "conformance test", "pinned constants", "one implementation", "judgment never blocks", "rule ships with its assertion"]
touches: ["scope-razor", "scope-provenance", "set-closure-check", "epic-approval-gate", "decision-record", "citation-check", "design-warrant", "approval-brief", "eval-outcome-grader"]
last_updated_by: "#1291"
status: active
verification: verified
---

# Rule Set Enforcement

A rule set is the single normative home for its rules only while a build fails when a restatement drifts from it. The scope razor is kept honest by four things: one home, one implementation of the mechanically decidable half, a conformance test pinning the two together, and an assertion that ships in the same story as the rule it pins.

## How It Works

The rules split by decidability. Counts, presence tests, citation comparisons, name matching and the closure walk go to one shared checker every stage invokes, and they block. The two judgments, whether a phrase names a mechanism and whether an alternative was genuinely viable, are prevented while the draft is written and surfaced to the reviewer as observations that never block.

Three restatements would diverge, and the divergence would be undetectable: a gate would check one stage's copy while another stage drafted under its own. The checker's constants are therefore pinned to the normative prose by a conformance test, so the two fail a build rather than drifting in silence.

A rule and the assertion pinning it ship in the same story. Shipping the rule in one story and its assertion in another leaves a window in which the claim is unenforced. A check living in a gate's prompt would mean either a second implementation or an unchecked rule elsewhere, because one stage that adopted the rules has no gate agent at all.

## Key Invariants

1. The rule set has one normative home; a stage's restatement is a pointer, and the home governs on conflict.
2. The mechanically decidable rules have exactly one implementation, and a conformance test pins its numbers to the normative statement so the two cannot drift apart without failing a build.
3. A judgment rule never blocks: it is prevented while drafting and reported to the reviewer as an observation.
4. An observation about an item is produced by a party other than the one that wrote it.
5. A rule and the assertion that pins its wording ship in the same story, so no window exists in which the claim is unenforced.
6. A rule in the shared checker fires only on a draft that declares what the rule assumes; a draft that declares no story raises no story finding.

## Integration Points

- [scope-razor](scope-razor.md) — the rule set this enforces, whose counted limits and content rules supply the pinned constants.
- [scope-provenance](scope-provenance.md) — the load-bearing rule, whose citation comparison is one of the mechanically decidable checks.
- [set-closure-check](set-closure-check.md) — a rule placed in the shared checker rather than a gate's prose for exactly this reason.
- [epic-approval-gate](epic-approval-gate.md) — invokes the shared checker and carries the non-blocking observations into its digest.
- [decision-record](decision-record.md) — the stage with no gate agent of its own, which is what settles where a check must live.

- [citation-check](citation-check.md) — one of the mechanically decidable checks, comparing a fragment against a materialized copy.
- [design-warrant](design-warrant.md) — a rollup rule placed in the shared checker rather than a gate's prose, for the same reason.
- [approval-brief](approval-brief.md) — a placement rule in the shared checker: an ADDRESS risk listed in two placing groups blocks filing.
- [eval-outcome-grader](eval-outcome-grader.md) — runs the shared checker's clean-body assertion over every issue body a trial sent.

## Decision Log

### 2026-09-13 — #576 — Split from the scope razor: how the rules are kept honest

Split from scope-razor, which was at its own-content capacity and was describing two things: what the rules are, and what makes a restatement of them fail a build. The seam holds because each half is loadable alone. A question about how many out-of-scope items a draft may hold never needs the pinning mechanism, and a question about why a check lives in the shared checker rather than a gate's prompt never needs the counts. This epic is what forced the seam: it added a rule that a rule ships with its assertion in the same story, and the rules it added were placed in the shared checker precisely because a gate instruction is something a model can drop. The parent's Decision Log stays whole and is not copied here.

### 2026-09-21 — #759 — A shared rule fires only on a draft that declares what it assumes

Four stages invoke this checker and they write different documents. The story rules read every third-level heading as a story, so they demanded a provenance label on each decision a record states — the one item the rule set says outright carries no label. A record with six decisions produced six blocking findings, and the stage prescribing the check could satisfy it on no draft it produced. The sibling ordering rule had already answered this by asking whether the draft declares a story at all and skipping when it does not. The story rules now ask the same question, through the same definition, so the guard is one definition with two callers rather than two guards that can disagree. Refuted alternative: give the record stage its own checker, or a flag naming which document it is drafting. A competent engineer would take it, because it makes each stage's rules explicit at the call site. It loses because the divergence it invites is the one this page exists to prevent: two implementations of the same rules, drifting in silence, with the conformance test pinning only one of them.

### 2026-10-16 — #934 — Reciprocal link from approval-brief

Mechanical reciprocity fan-out: the shared checker now blocks a decision record whose approval brief lists one ADDRESS risk in two placing groups. A risk listed in no group still passes. Follow the link for the grouping rules.

### 2026-12-24 — #1291 — Reciprocal link from eval-outcome-grader

Mechanical reciprocity fan-out. The clean-body grader runs the shared checker over every body a trial sent, so a rule change moves the grader with it. Nothing about this page's own behaviour changed.
