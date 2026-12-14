---
title: "Close Record: Criterion evidence through guarantees"
epic: "#1096"
feature: "Executable Evidence"
date: 2026-12-14
nexus_version: 1.42.0
analyze: ran 2026-12-14 @ 3cb373b86649d3bf985ea506b366347a5ecaccb7
record: "#1229"
record_hash: 8639ade05d03b2ae761289a749d65a8d429923e9e163680831a6dfd1fccd6706
range:
  - repo: sameera/nexus
    pr: 1230
    base: 2eb395936e87b638315db554a43756d15b4b4cc1
    head: 2b1e1ec8c6e2fc80d39374a801434fe17412dd72
story_ranges:
  - story: "#1203"
    ranges:
      - { repo: sameera/nexus, pr: 1230, base: 2eb395936e87b638315db554a43756d15b4b4cc1, head: 2b1e1ec8c6e2fc80d39374a801434fe17412dd72 }
  - story: "#1204"
    ranges:
      - { repo: sameera/nexus, pr: 1230, base: 2eb395936e87b638315db554a43756d15b4b4cc1, head: 2b1e1ec8c6e2fc80d39374a801434fe17412dd72 }
  - story: "#1205"
    ranges:
      - { repo: sameera/nexus, pr: 1230, base: 2eb395936e87b638315db554a43756d15b4b4cc1, head: 2b1e1ec8c6e2fc80d39374a801434fe17412dd72 }
landed_check:
  - story: "#1203"
    result: unchanged
    prs:
      - { repo: sameera/nexus, pr: 1230, result: unchanged }
  - story: "#1204"
    result: unchanged
    prs:
      - { repo: sameera/nexus, pr: 1230, result: unchanged }
  - story: "#1205"
    result: unchanged
    prs:
      - { repo: sameera/nexus, pr: 1230, result: unchanged }
---

# Close Record: Criterion evidence through guarantees

## Key Decisions

- **D1 — A guarantee states what it serves in a fixed sentence before its decision citation (#1229).** In an epic where any criterion carries an ID, every guarantee carries `Serves:` followed by qualified references separated by commas, or by `none`. The decision citation stays last. In an epic with no IDs, no guarantee carries the statement. **Why:** The record may hold only prose, so the citation must be visible text. Released versions find a guarantee's decisions only in a closing parenthetical that holds nothing but decision IDs. A sentence before that parenthetical leaves their reading unchanged. A fixed form also separates a citation from a guarantee that only mentions a criterion ID as an example. **Refuted alternative:** Put the criteria inside the closing parenthetical, beside the decision IDs. It is shorter and keeps all citations in one place. It lost because released versions would then read no decisions at all for that guarantee.
- **D2 — A toolkit check against the live stories stops filing (#1229).** The serves check stops filing when a guarantee has no statement, has a malformed one, or cites an ID that names no live criterion of the epic. Malformed covers a reference with no story number, a statement that gives both `none` and references, and more than one statement. The check runs at the checkpoint and again just before filing, and reads the stories from GitHub each time. It counts the record's own pending changes as applied: a criterion the record adds can be cited, one it removes cannot, and a reworded one keeps its ID. A change the record marks as unresolved is not counted. A removed line, a criterion of a withdrawn story and a criterion of another epic are not live. The whole epic follows the rule when at least one live criterion carries an ID. If a story cannot be read, filing stops and the message names that story. **Why:** The lead often applies a promised change while the checkpoint is waiting, so an earlier copy of the epic may be out of date. A pending change may still be filed for the approver to resolve, so refusing a citation to it would force the lead to edit the story first. Checking again just before filing catches a hand edit made after the checkpoint. **Refuted alternative:** Check against the copy of the epic the run read at its start. It needs no further read and cannot fail on the network. It lost because it would refuse a correct citation to a criterion the lead has just added, and accept one to a criterion just removed.
- **D3 — The statements themselves show that a record was filed after this change (#1229).** A later stage reads an approval-first record as a citing record when at least one guarantee carries a serves statement, and `Serves: none.` counts. An approval-first record with no guarantee left is also read as a citing record, one that cites nothing. Every other record is read as it was before this change, and that includes every old-format record. A revision of an approved record that carries no statements adds none, and the serves check does not apply to it. The toolkit decides this from the approved text, never from a choice the model makes. **Why:** The record text is hashed and may hold no hidden marker, so the test must rest on visible text. Filing requires a statement on every guarantee, so one statement is enough to identify the record. A revision keeps its record's format, and adding citations to earlier records is out of scope. A lead may cut every guarantee, and #1205 still promises the gaps in that case. **Refuted alternative:** Open the guarantees section with one fixed sentence saying that the guarantees cite criteria. It also covers a record with no guarantees, without a special case. It lost because it is a second statement of the same fact, and a hand edit could make it disagree with the guarantees.
- **D4 — The toolkit computes each criterion mark, on every run (#1229).** The verdict step computes each criterion mark after the model's judgments are complete. It uses the approved record, the guarantee marks of the same verdict, and the live criteria of the covered stories. `failing` wins over `judged`, and `judged` wins over `tested`. The verdict names the citing guarantees that hold the winning mark. A cited guarantee that this verdict did not judge, such as one that spans stories, still gets its mark from the same test check by the existing rule. Whether the code holds, breaks or leaves a guarantee unconfirmed does not affect the mark. Every run computes the marks again, including a run that only records answers, on the same head or a moved one. A cited criterion that the run gave no judgment still gets a line with its mark. **Why:** The toolkit already computes guarantee marks so that a model cannot write them, and the same reason applies here. The marks are computed after the judgments, so they cannot influence them. The live criteria are read from the stories and not from the model's results, so a criterion the model skipped is still shown. **Refuted alternative:** Copy the criterion marks forward when the head has not moved. It needs no story read. It lost because guarantee marks can change on an unmoved head, when a test check is first recorded after the earlier verdict. The two sets of marks would then disagree.
- **D5 — A coverage gap is one line of information, not an item (#1229).** For a citing record, the verdict lists every live criterion with an ID in the covered stories that no guarantee cites. The list is one line under "Worth a look", and it gives each criterion by its ID. A gap gets no item number and no severity. It is not counted in the headline, in the severity counts or in the checks by hand. A criterion without an ID is never a gap. It stays a check by hand, as today. **Why:** Blocking, answers and close all work from numbered items and their counts. A gap that is never an item cannot affect any of them, in this release or an earlier one. Earlier releases skip verdict data they do not know. **Refuted alternative:** Report each gap as a low finding. It would reuse the numbering, the carry-over between runs and the existing layout. It lost because each gap would raise the low count in the headline and in the data close reads, and would stay open on every run with no way to answer it.
- **D6 — Marks and gaps appear only in the verdict on a pull request (#1229).** A run without a pull request keeps its terminal report as it is, with no criterion marks and no gaps. **Why:** A verdict is published only on a pull request. A run without one has no test result and computes no guarantee marks, so there is nothing to derive a criterion mark from. **Refuted alternative:** Print the gaps in the terminal report. The lead would see them before opening a pull request. It lost because the model writes that report, so nothing would check the list.
- **D7 — A verdict uses the criteria as they stand when it is written (#1229).** A criterion added to a story after the record was approved is listed as a gap until a revised record cites it. A citation to a criterion that has since been removed has no effect, and the verdict does not mention it. A reworded criterion keeps its ID, so its citations still hold. **Why:** A new criterion that no guarantee covers is the case the gap list exists to show. A removal was a deliberate act by the lead, so a warning would ask for nothing. An ID is never reused, so an old citation cannot point at a different criterion. **Refuted alternative:** Name each citation to a removed criterion in the verdict. It would show that the record is out of date. It lost because the line would repeat on every verdict until someone revised an approved record that still holds.
- **New read-only nexus record-serves; a revision passes the approved body as --approved and the check skips when that record carries no statements.** (a decision stub the verdict on sameera/nexus#1230 confirmed). **Why:** The toolkit, not the model, must decide whether the check applies (D3), and the amendment check cannot see the approved record. **Refuted alternative:** Fold the check into razor-check --record.
- **coverage entries { criterion, mark, guarantees } beside results, rendered into the evidence table's mark column.** (a decision stub the verdict on sameera/nexus#1230 confirmed). **Why:** Earlier releases refuse a mark on a criterion result but skip unknown block fields. **Refuted alternative:** A mark on criterion results.
- **Optional gaps list of <story>:AC<k> beside coverage, rendered as one line under Worth a look.** (a decision stub the verdict on sameera/nexus#1230 confirmed). **Why:** Earlier releases skip unknown block fields, and a list outside the item registry cannot reach any count. **Refuted alternative:** Gap entries inside coverage with no mark.

## Deviation Rationale

none

## Guarantee Evidence

- G1 — judged
- G2 — judged
- G3 — judged
- G4 — judged
- G5 — judged
- G6 — judged
- G7 — judged
- G8 — judged
- G9 — judged
- G10 — judged
- G11 — judged
- G12 — judged
- G13 — judged
- G14 — judged
- G15 — judged
- G16 — judged
- G17 — judged
- G18 — judged
- G19 — judged
- G20 — judged
- G21 — judged

## Waived Stories

none

## Deferred Scope

none
