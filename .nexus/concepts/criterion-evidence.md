---
title: "Criterion Evidence"
aliases: ["criterion mark", "criterion evidence mark", "serves statement", "citing record", "criterion coverage gap", "uncited criterion"]
touches: ["guarantee-evidence", "criterion-id", "decision-record", "verdict-layout", "conformance-gate", "answer-recording-run"]
last_updated_by: "#1272"
status: active
verification: verified
---

# Criterion Evidence

Each guarantee in a decision record states which acceptance criteria it serves, by their qualified IDs, or states that it serves none. Analyze lists, for each cited criterion, every guarantee that cites it, and gives the criterion no mark from test results. A criterion with an ID that no guarantee cites is listed as a coverage gap, which is information and never blocks.

## How It Works

When any criterion of the epic carries an ID, every drafted guarantee ends with a serves sentence. The sentence sits before the guarantee's closing decision citation. Before filing, and again on the final text, a check reads the epic's stories from GitHub. Filing stops when a guarantee has no sentence, has a malformed one, or cites an ID that names no live criterion. The record's pending story changes count as applied.

A record with at least one serves sentence is a citing record. For a citing record, the toolkit lists each cited criterion with every guarantee that cites it, after the model's judgments. Live criteria with IDs in the covered stories that no guarantee cites appear on one line of the verdict. The guarantee lists and gaps are computed again on every run, from the stories as they stand then.

## Key Invariants

1. A criterion's list of citing guarantees never changes the judgment of whether the criterion is met, and it adds no finding or departure.
2. The model never writes a criterion's guarantee list or a coverage gap. The toolkit computes both from the approved record and the live criteria.
3. A coverage gap has no item number and no severity. It enters no count or headline, changes no review event or close outcome, and needs no answer.
4. A record with no serves sentence, or an epic with no record, gets no criterion guarantee list and no gap, and its verdict is otherwise unchanged.
5. A revision of an approved record whose guarantees carry no serves sentence adds none, and the filing check does not apply to it.
6. Each live criterion with an ID in a story the pull request covers gets exactly one of a list of citing guarantees or a gap. No other criterion gets either.
7. A run without a pull request shows no criterion guarantee lists and no gaps.

## Integration Points

- [guarantee-evidence](guarantee-evidence.md) — supplies the guarantees a criterion's row lists. A criterion gets no mark from their test results.
- [criterion-id](criterion-id.md) — the qualified IDs a guarantee cites. A criterion without an ID cannot be cited and stays a check by hand.
- [decision-record](decision-record.md) — carries the serves sentences as visible prose, and its stage runs the filing check twice.
- [verdict-layout](verdict-layout.md) — shows the citing guarantees on the criterion's evidence row and the gaps on one line under "Worth a look".
- [conformance-gate](conformance-gate.md) — the gate whose pull-request verdict carries the criterion guarantee lists and gaps.
- [answer-recording-run](answer-recording-run.md) — computes the guarantee lists and gaps again on every run, on an unchanged head too.

## Decision Log

### 2026-12-14 — #1096 — Criteria get evidence through the guarantees that cite them

Analyze marked each guarantee but no criterion, so a criterion that no guarantee covered looked the same as one that several tested guarantees covered. Each guarantee now cites the criteria it serves in a visible sentence, because the hashed record may hold no hidden marker. The sentence sits before the decision citation, so earlier releases still read the guarantee's decisions. The filing check reads the live stories, because the lead often edits a story while the checkpoint waits. The toolkit computes the marks on every run, because a guarantee mark can change on an unmoved head when a test result is recorded later. A gap is not a finding, because a finding would raise the low count and stay open with no way to answer it. Refuted alternative: put the cited criteria inside the closing parenthetical beside the decision IDs. It is shorter, but released versions would then read no decisions for that guarantee.

### 2026-12-19 — #1270 — Stories are read where they were filed, and one citation gives one answer

Story reads failed when the configured repository named a host. The verdict step could also read another issue under the same number when stories live in a separate repository. The filing check, the verdict step and the check before publishing now share one reader, so they cannot judge one citation against two issues. It reads the declared story repository, else the epic repository, else the checkout's own. A zero-padded citation made one criterion both a mark and a gap, so marks and gaps now parse a citation the same way. Filing also refuses a guarantee when a decision ID in brackets stands before its serves sentence and the record reader reads no decisions for that guarantee. A guarantee that also ends with a decision citation still passes, and only the closing citation is read. The refusal sits in the filing check and not in the shared reader, because a stricter reader would remove marks from records already approved in that form. Refuted alternative: reject leading zeros in the citation pattern. Approved records are read through that pattern too, so an approved padded citation would turn from a mark into a gap.

### 2026-12-20 — #1272 — A criterion's row lists every guarantee that cites it, with no mark from test results

Epic #1272 dropped the tested and judged grades from guarantees, because a passing named test did not show that a guarantee held. A criterion mark worked out from those grades would carry the same overstatement. A criterion's row now lists every guarantee that cites the criterion. Before this change it listed only the guarantees that held the worst mark. Coverage gaps are unchanged. This withdraws the criterion marks of the #1096 entry on this page. Refuted alternative: keep a criterion mark worked out from the guarantees' test results. It keeps a one-word summary per criterion, but it grades the criterion by test results, against the epic's story #1275.
