---
title: "Close Record: Stable criterion IDs"
epic: "#1095"
feature: "Executable Evidence"
date: 2026-12-13
nexus_version: 1.34.0
analyze: ran 2026-12-13 @ 10f4871669cb42ba675e92f94550ec3a4feeb330
record: "#1173"
record_hash: e0fa927c87a87bb223e4f383670877ccbdefe7ca7469b42766a38bcd766ade93
range:
  - repo: sameera/nexus
    pr: 1174
    base: 16b979bd2d4110cbcbc78427f1ad62a6eaf9e148
    head: c6187bca4bbe7e44025e3317fb420186ea165590
story_ranges:
  - story: "#1169"
    ranges:
      - { repo: sameera/nexus, pr: 1174, base: 16b979bd2d4110cbcbc78427f1ad62a6eaf9e148, head: c6187bca4bbe7e44025e3317fb420186ea165590 }
  - story: "#1170"
    ranges:
      - { repo: sameera/nexus, pr: 1174, base: 16b979bd2d4110cbcbc78427f1ad62a6eaf9e148, head: c6187bca4bbe7e44025e3317fb420186ea165590 }
  - story: "#1171"
    ranges:
      - { repo: sameera/nexus, pr: 1174, base: 16b979bd2d4110cbcbc78427f1ad62a6eaf9e148, head: c6187bca4bbe7e44025e3317fb420186ea165590 }
  - story: "#1172"
    ranges:
      - { repo: sameera/nexus, pr: 1174, base: 16b979bd2d4110cbcbc78427f1ad62a6eaf9e148, head: c6187bca4bbe7e44025e3317fb420186ea165590 }
landed_check:
  - story: "#1169"
    result: unchanged
    prs:
      - { repo: sameera/nexus, pr: 1174, result: unchanged }
  - story: "#1170"
    result: unchanged
    prs:
      - { repo: sameera/nexus, pr: 1174, result: unchanged }
  - story: "#1171"
    result: unchanged
    prs:
      - { repo: sameera/nexus, pr: 1174, result: unchanged }
  - story: "#1172"
    result: unchanged
    prs:
      - { repo: sameera/nexus, pr: 1174, result: unchanged }
---

# Close Record: Stable criterion IDs

## Key Decisions

- **D1 — The ID is `AC<k>`, local to its story, kept only in the criterion's visible text (#1173).** A criterion's ID is `AC` and its number, written at the start of the criterion's text on the story issue, after the checkbox, as `AC<k>:`. It carries no story number. Outside its story it is cited as a qualified reference, such as `1169:AC2`. No hidden map and no machine block carries it, and the resolver does not change. The lead chose the `AC<k>` form after reviewing the alternatives. **Why:** The story issue already identifies the story, so a number inside it needs no story prefix, and the ID can exist before the story's issue number does. `AC<k>` is the name leads and analyze already use, so it stops shifting rather than being replaced. An ID in the text survives every rebuild with no extra work, survives a hand edit that keeps it, and its absence marks a story filed before this change. **Refuted alternative:** Write the qualified form, such as `1169:A2`, into the story itself. Any copy of the criterion would then name its own story. It lost because the story's issue number exists only after the issue is created, so every story would have to be changed after filing to add its IDs.; Use a prefix that cannot be confused with analyze's positional `AC<k>`, such as `A<k>` or `C<k>`. A reader could then tell a stable ID from a position by its name alone. It lost because a prefix one letter away still reads as `AC<k>`, and making `AC<k>` itself stable leaves one form to learn.; Keep a map from criterion to ID in a hidden machine block on each story issue, as the epic keeps its own metadata block. Readers would get a clean lookup and the visible text would stay unchanged. It lost because a hand edit that moves or rewrites a criterion silently breaks the map, and #1170's fourth criterion is exactly that case.
- **D2 — The epic stage numbers the criteria after the lead's cuts (#1173).** The derive step numbers each story's criteria AC1 to ACn, in list order, after the lead's cuts at the approval gate. The digest and the labelled draft carry no IDs. Each story body is transcribed from the derived body with its IDs, and the filing check refuses a story body whose criteria lack usable IDs before any issue is created. The filing run is unchanged. **Why:** Numbering after the cuts gives each story contiguous numbers, and numbering in the derive step, which is deterministic code, means no model counts IDs. Because the ID needs no issue number, the story can be filed with its IDs, so no story body changes after approval and the epic-approval-gate rule stays as it is. The filing check catches a transcription that dropped or altered an ID. **Refuted alternative:** The filing run writes the IDs into each story after the story's issue exists, in the pass that already rewrites references to issue numbers. The approved text and the derive step stay unchanged. It lost because it changes every story body after approval, which the epic-approval-gate page allows only for the reference rewrite, and it was needed only while the ID carried the story's number.
- **D3 — ID rules travel in the amendment wording, and the amendment check enforces them (#1173).** The record stage still never edits a story issue. A reworded criterion's new wording keeps its ID. An added criterion takes the next free number, and two additions to the same story in one record never take the same number. A removed criterion becomes a removed line that keeps its ID, so the highest number on the issue is always the highest ever used. The amendment check reports an ID in the old wording that is missing from the new wording, a new ID at or below a number the issue already carried, and a duplicate new ID. The lead chose the removed line at the clarification gate. **Why:** The decision-record stage only states wording. The lead applies it, and the amendment check verifies it. So the ID rule has to be in the wording, and it has to be checked where wording is already checked. A removed line keeps the highest number visible on the issue itself. Without it, removing the highest criterion and then adding one would reuse its number, and every earlier verdict citing it would silently point at the new criterion. **Refuted alternative:** Number an addition one above the highest current ID and delete removed criteria outright. The story stays clean and there is no marker to explain. It lost because removing the highest-numbered criterion makes its number free again, which breaks #1170's second criterion whenever the removed criterion is the highest.
- **D4 — Analyze chooses the name for each criterion, within its story (#1173).** A story with no usable ID is named by `AC<k>` position, as today. In a story with at least one usable ID, a criterion with a usable ID is named by it, and a criterion without one is named `position <k>` among the story's live criteria and listed as a check by hand, so the lead can give it the next free number. Removed lines are never judged. **Why:** #1172 requires each story to be named by ID or by position according to that story alone, and a story filed before this change keeps the names its existing verdicts and answers already use. In a story that carries IDs, `AC<k>` means an ID, so a position there needs a different form, or a reader would take it for the ID of another criterion. Deciding for each criterion means one criterion added by hand without an ID does not push the whole story back to positions. **Refuted alternative:** Decide for each story: a story counts as carrying IDs only if every criterion has a usable ID, and otherwise the whole story falls back to positions. That is one simpler rule. It lost because a single criterion added by hand without an ID would turn every stable citation in the story back into shifting positions, which is the failure this epic removes.
- **D5 — The verdict step checks every criterion citation (#1173).** The deterministic verdict step, not only the analyze instructions, checks every criterion citation in results, findings, unconfirmed items, carried-forward results and answers against the live stories' usable IDs. In a story that carries IDs, `AC<k>` is read as an ID and never as a position. A citation that names a criterion with a usable ID by its position is refused before publishing. An ID that names no live criterion of its story, including one that now names a removed line, is reported by that ID, and nothing is applied or carried for it. **Why:** The criterion name in a result is the key an answer-recording run carries that result forward by. One wrong name from the model would silently split a criterion's history or attach it to the wrong criterion. #1171's third criterion requires analyze to report the ID and apply nothing, and that must be reproducible and not depend on the model. **Refuted alternative:** Change only the analyze instructions to cite IDs, and trust the model. This needs no code change and matches how citations are written today. It lost because nothing would catch a positional name or an invented ID, and the refusal #1171 requires would then depend on the model.
- **When an amendment's Old wording has no AC<k>: ID, rebuild the one live line it matches and report only a struck-out line that is still a checklist item; stay silent when no single line matches.** (a decision stub the verdict on sameera/nexus#1174 confirmed). **Why:** The ID stays on the live line after a text swap, so only removals can break it, and a guessed line would raise a false BLOCKER at approval. **Refuted alternative:** Applying the reword rules to the ID found on the live line, which flags every valid prefix-less reword as id-dropped.

## Deviation Rationale

none

## Guarantee Evidence

- G1 — judged
- G2 — judged
- G3 — judged
- G20 — judged
- G21 — judged
- G5 — judged
- G6 — judged
- G22 — judged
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

## Waived Stories

none

## Deferred Scope

none
