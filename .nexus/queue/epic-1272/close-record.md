---
title: "Close Record: Evidence that matches what tests prove"
epic: "#1272"
feature: "Executable Evidence"
date: 2026-12-20
nexus_version: 1.53.0
analyze: ran 2026-12-20 @ 2c8551b1e2a2fe60dc61165532c0f0e14d3bdd0a
record: "#1277"
record_hash: b7a1a22e201195a64b47aacaa2935933d56d74ba9d6eb6cdb1f647c6b087eb3e
range:
  - repo: sameera/nexus
    pr: 1278
    base: a3acc4ad5fc4aac81ed2213edb7b4af1feded9a9
    head: 925a6c6bf87813cad8c26d12fc799e955c9f1657
story_ranges:
  - story: "#1273"
    ranges:
      - { repo: sameera/nexus, pr: 1278, base: a3acc4ad5fc4aac81ed2213edb7b4af1feded9a9, head: 925a6c6bf87813cad8c26d12fc799e955c9f1657 }
  - story: "#1274"
    ranges:
      - { repo: sameera/nexus, pr: 1278, base: a3acc4ad5fc4aac81ed2213edb7b4af1feded9a9, head: 925a6c6bf87813cad8c26d12fc799e955c9f1657 }
  - story: "#1275"
    ranges:
      - { repo: sameera/nexus, pr: 1278, base: a3acc4ad5fc4aac81ed2213edb7b4af1feded9a9, head: 925a6c6bf87813cad8c26d12fc799e955c9f1657 }
  - story: "#1276"
    ranges:
      - { repo: sameera/nexus, pr: 1278, base: a3acc4ad5fc4aac81ed2213edb7b4af1feded9a9, head: 925a6c6bf87813cad8c26d12fc799e955c9f1657 }
landed_check:
  - story: "#1273"
    result: unchanged
    prs:
      - { repo: sameera/nexus, pr: 1278, result: unchanged }
  - story: "#1274"
    result: unchanged
    prs:
      - { repo: sameera/nexus, pr: 1278, result: unchanged }
  - story: "#1275"
    result: unchanged
    prs:
      - { repo: sameera/nexus, pr: 1278, result: unchanged }
  - story: "#1276"
    result: unchanged
    prs:
      - { repo: sameera/nexus, pr: 1278, result: unchanged }
---

# Close Record: Evidence that matches what tests prove

## Key Decisions

- **D1 — Nexus ranks weakening findings high (#1277).** Nexus issues weakened-test and suite-weakening findings at high severity from the weakening review's structured answer, and the analyze model no longer chooses their severity. A tag the record does not carry, and a named tag present at the base but missing at the head, stay low. When a weakened-test finding names a test carrying a missing tag in the same file, the ID step drops the low missing-tag finding, so one deletion gives one item. The ID step sets each weakening finding's anchor itself from the finding's kind, its file and, for a weakened test, the test's full name, so a rerun of the review finds the same item ID and its answer. **Why:** The epic's assumption makes high the only level that starts a fix round, and raiden's three real weakenings were model-written findings ranked low. Severity set by Nexus can be tested and cannot drift with model wording, as the guarantee-evidence page's invariant 3 already requires for what the check yields. An anchor the model words would change between reruns and lose answers. A missing tag stays low because it is a naming fact; deleting a test that asserted something is caught as a weakened test, which makes the low finding for the same test redundant. **Refuted alternative:** Change only the analyze instruction from low to high. It is the smallest change, but severity would still be a model choice, and the fix loop would rest on it with no test of the outcome.
- **D2 — The weakening review covers every changed test (#1277).** The weakening review covers every existing test in a changed test file, tagged or not, and every changed file for suite weakening. It runs on every full pull-request analyze, with or without a test-run result, and gets the record's guarantees and decisions. On an answer run with a moved head, which includes implement's later analyze rounds, it runs again when the pull request's own changed files differ since the earlier verdict's head, and the reviewer gets those files. A trunk merge or a rebase alone does not rerun it. It also runs again when the earlier verdict predates the weakening review or records it as skipped. An answer run on an unchanged head never runs the review and is never refused for lacking one. When its earlier verdict has no weakening lists, it records the review as skipped, with empty lists. **Why:** Story #1273 AC1 is about an existing test, and most existing tests carry no tag. After #1274 and #1275 the review cannot depend on named tests, because marked guarantees may have none and no grade needs a fit. Weakening is a property of the diff, so it needs no suite result. A fix round can change a test helper or a setup file, so rerunning only for test or suite-configuration files would miss it. The own-change set keeps the answer-recording-run page's invariant 2, so trunk merges cost no second review. The record's decisions let the reviewer tell a deliberate behaviour change from a weakening. An answer run on an unchanged head reads no code, so it cannot run the review; recording the review as skipped keeps the field always written and still forces a review of the pull request's own changes before the lists can carry forward. **Refuted alternative:** Keep reviewing only the named tests of guarantees with a passing named test, as today. It is cheaper, but it misses weakened untagged tests, which is the failure the epic names.
- **D3 — A fixed sentence in the guarantee marks UI, I/O and timing (#1277).** A guarantee is marked as UI, I/O or timing behaviour by the fixed no-test statement inside its own sentence, placed before the Serves statement. The architect drafts it, and the decision-record stage's guarantee check reads it through the one record reader that implement and analyze also use. Allowed values are UI, I/O and timing; any other value or position is refused. **Why:** Story #1274 AC1 needs the lead to see the mark before approval. A statement inside the sentence survives revisions and regrouping, as Serves does. One reader means implement and analyze cannot disagree about which guarantees are marked. **Refuted alternative:** A separate heading group under Guarantees for guarantees checked by reading. It is easy to scan, but grouping already says what a reviewer checks, a guarantee cannot sit under two headings, and regrouping would silently change whether a test is required.
- **D4 — Implement skips the named test only for marked guarantees (#1277).** Implement reads the no-test statement in every prompt that carries the named-test rule: the story session, the last story's sweep and the fix round. A marked guarantee is left out of the named-test instruction in each of them, and the session is told to add no slow, end-to-end or timing-dependent test only to cover it. Every other guarantee, and every guarantee in a record without statements, keeps today's instruction. Both harnesses get identical text. **Why:** The rule of one named test per guarantee caused the growth in slow, flaky tests on raiden. The epic keeps that rule only where a unit test checks the guarantee well. A fix round that still asked for a named test for a marked guarantee would bring the slow test back on the first fix. **Refuted alternative:** Let each story session decide which guarantees to name, with no change to the record. It needs no record change, but the lead could not see or approve the choice, and each session could decide differently.
- **D5 — The verdict shows a test result, not a grade (#1277).** The tested, judged and failing mark is replaced by a per-guarantee test result: passed at the head, failed at the head, or nothing shown. The test-fit judgment is dropped. A passed result or no result never changes a guarantee's verdict, and a failed result acts only through its critical departure. Criterion rows lose their marks and keep the list of guarantees that cite them and their coverage gaps. A criterion row's guarantee list changes meaning: today it lists only the guarantees holding the worst mark, and afterwards it lists every guarantee that cites the criterion. With no result or no report, the check writes its own note naming the test-run command and does not copy the test-run command's reason text. A failing named test stays one critical departure citing the test. **Why:** On raiden, 7 of 13 pull requests had a broken guarantee marked tested, so a grade built from a passing test overstated safety. A plain fact about the test does not. With no mark to explain, a criterion row's list is only useful when it names every citing guarantee. **Refuted alternative:** Keep the fit reviewer and show passed only when it accepts the fit. It filters mislabelled tests, but the raiden breaks passed that filter, it costs a reviewer judgment per guarantee per round, and it turns the fact back into a grade, against story #1275 AC1.
- **D6 — Close shows the newest test result and reads old verdicts (#1277).** Close states each guarantee's newest test result from the verdicts that covered it, in the D5 form, in both the close record and the close comment, under a section no longer named for evidence. It reads verdicts published before this change by mapping tested to passed, failing to failed and judged to nothing shown. Close never refuses because a named test passed or showed nothing; a failing named test stops close only through its open critical departure. **Why:** Story #1275 AC2. Adopters have open epics whose verdicts carry the old marks, and close must show them without the grade. **Refuted alternative:** Read only new-format verdicts and show old ones as nothing. It is simpler, but it drops real pass and fail facts from epics already in flight.
- **D7 — A Go test carries its tag in a subtest name (#1277).** A Go test carries its guarantee tag in a subtest or display name, never only in a comment. Implement's naming instruction says so for any language whose test function names cannot hold a colon, with Go as the example. The tag reader and the test-run command's matching are unchanged. **Why:** Go keeps the colon in subtest names, so a report that lists subtests already carries a tag the shared reader matches. The epic puts the test-run command out of scope, and this needs no change to its matching. **Refuted alternative:** A Go-specific tag form in the function name, read by a widened tag reader, so top-level tests count without subtests. It lost because the test-run command filters with the same reader, so widening it changes that command, and an underscore form risks false matches against the guarantee-evidence page's invariant 1.
- **D8 — A comment-only tag is named on its guarantee's row (#1277).** Nexus finds a comment-only tag from the head's source alone, whether or not a test-run result or report exists. The scan of the head's test files keeps each tag's line and whether that line is a comment. A comment-only tag is reported as a rejected named test for its guarantee. The entry names the file and line, and for Go also the test function the comment belongs to. The reason says the tag is in a comment and not in a test name, so it is not counted. It carries no severity. **Why:** Story #1276 AC2. On raiden the not-run reason pointed at a judgment gap when the real cause was a naming mistake. Today's not-run entry appears only when a report exists, and the scan keeps no line, so a Go command with no report would name nothing. **Refuted alternative:** Make it a low finding. It would show under the low items, but a rejected entry already sits on the guarantee's row, and a finding would add an item ID and an answer burden for a naming note.
- **D9 — The test-run command's no-report text stops saying judged (#1277).** The test-run command's no-report reason and its help line change wording so that neither says a guarantee is marked judged. Its behaviour does not change. The epic's Out of Scope line is narrowed to say so. **Why:** D5 removes the judged grade. Without this change, every test-run comment for a command with no report would still tell the lead that every guarantee is marked judged, which contradicts the verdict beside it. **Refuted alternative:** Leave the test-run command untouched and accept the stale word on its comments. It keeps the epic's boundary whole, but the lead reads two contradicting statements on the same pull request.
- **D10 — New verdicts stay readable by earlier releases (#1277).** A verdict written after this change keeps every old field of its machine block in a form earlier releases accept. No guarantee row carries the old grade, the criterion grade list is left out, every test-check guarantee carries its fit field explicitly set to empty (null), never left out, and the reviewer state stays ran, skipped or reused, now for the weakening review. Each guarantee's test result, each cited criterion's citing guarantees and the weakening review's lists go in new optional fields, which earlier readers ignore. The gaps field stays as it is. A new verdict always writes the weakening-lists field, even when both lists are empty, and the test check's existing reviewer state says whether the weakening review ran, was skipped or was reused. The weakening-lists field holds only the two lists and carries no state of its own. The new reader still accepts a verdict that carries the old grades, and maps them as D6 says. **Why:** The verdict-layout page's invariant 5 and the conformance-gate page's invariant 7 require earlier releases to read a new verdict as before. Today's reader refuses a grade other than tested, judged or failing, a criterion entry with an unknown grade, a test-check guarantee whose fit field is missing or malformed, and a reviewer state outside ran, skipped or reused. Close, the answer run and implement all read the block through that reader, so a new value in an old field would stop all three on an earlier release. **Refuted alternative:** Write passed, failed or nothing into the old grade field. It keeps the block smaller, but every earlier release would refuse the verdict, and close would stop on an epic whose stories were analyzed by mixed releases.
- **A full run, and an answer run whose review must run, refuse a draft that has no weakening field.** (a decision stub the verdict on sameera/nexus#1278 confirmed). **Why:** The field is always written, even empty, so a skipped review cannot pass as a clean one. **Refuted alternative:** Treat a missing field as two empty lists.
- **The recorded test check sets reviewer to ran, or reused when the weakening review is carried, and sets every fit to null.** (a decision stub the verdict on sameera/nexus#1278 confirmed). **Why:** Earlier releases refuse a missing fit and a reviewer state outside ran, skipped or reused. **Refuted alternative:** Drop the fit and reviewer fields; an earlier release's close would then refuse the verdict.
- **The draft reader keeps accepting testFit and the ID step does nothing with it.** (a decision stub the verdict on sameera/nexus#1278 confirmed). **Why:** A draft written by an earlier release's analyze prompt does not fail on a field it was told to write. **Refuted alternative:** Refuse a draft that carries testFit.
- **Close takes a guarantee's testResults entry when a verdict has one, else maps its old mark: tested to passed, failing to failed, judged to nothing.** (a decision stub the verdict on sameera/nexus#1278 confirmed). **Why:** D6 requires old verdicts in flight to show their real pass and fail facts. **Refuted alternative:** Read only new-format verdicts and show old ones as nothing.

## Deviation Rationale

none

## Named-Test Results

- G1 — named test passed at the head
- G2 — named test passed at the head
- G3 — named test passed at the head
- G4 — named test passed at the head
- G5 — named test passed at the head
- G6 — named test passed at the head
- G7 — named test passed at the head
- G29 — named test passed at the head
- G28 — named test passed at the head
- G8 — named test passed at the head
- G9 — named test passed at the head
- G10 — named test passed at the head
- G13 — named test passed at the head
- G14 — named test passed at the head
- G15 — named test passed at the head
- G16 — named test passed at the head
- G17 — named test passed at the head
- G18 — named test passed at the head
- G24 — named test passed at the head
- G27 — named test passed at the head
- G19 — named test passed at the head
- G20 — named test passed at the head
- G21 — named test passed at the head
- G11 — named test passed at the head
- G12 — named test passed at the head
- G22 — named test passed at the head
- G23 — named test passed at the head
- G25 — named test passed at the head
- G26 — named test passed at the head

## Waived Stories

none

## Deferred Scope

none
