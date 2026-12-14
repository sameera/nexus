---
title: "Close Record: The Record Checkpoint Offers to Apply the Changes That Block It"
epic: "#1188"
feature: "Scope Discipline"
date: 2026-12-14
nexus_version: 1.44.0
analyze: ran 2026-12-14 @ cc656905d8e7f28d46f6c4a42f95fa5de0fac7ea
record: "#1191"
record_hash: d231c74ea61f130e8bd2cc6d08b13249dddbcb6141b21ef4ddc68cccce92296a
range:
  - repo: sameera/nexus
    pr: 1234
    base: ebbc55dda5226560d106a0123cfdaaa994c960dd
    head: be765767ffa07743ec945d2189d9400bd11e27a4
story_ranges:
  - story: "#1189"
    ranges:
      - { repo: sameera/nexus, pr: 1234, base: ebbc55dda5226560d106a0123cfdaaa994c960dd, head: be765767ffa07743ec945d2189d9400bd11e27a4 }
  - story: "#1190"
    ranges:
      - { repo: sameera/nexus, pr: 1234, base: ebbc55dda5226560d106a0123cfdaaa994c960dd, head: be765767ffa07743ec945d2189d9400bd11e27a4 }
landed_check:
  - story: "#1189"
    result: unchanged
    prs:
      - { repo: sameera/nexus, pr: 1234, result: unchanged }
  - story: "#1190"
    result: unchanged
    prs:
      - { repo: sameera/nexus, pr: 1234, result: unchanged }
---

# Close Record: The Record Checkpoint Offers to Apply the Changes That Block It

## Key Decisions

- **D1 — The offer is its own question, asked before the four-exit question (#1191).** When at least one change is applicable, the stage shows the whole checkpoint and then asks one two-option question: apply the changes (recommended), or continue without applying. The four-exit question follows only when the lead continues. Without an applicable change, the new question is not asked. **Why:** The four-exit question already holds the most options one question can hold. Applying is also not an exit, because it returns to the checkpoint. A question of its own makes clearing the blockers the first choice the lead sees and leaves all four exits as they are. It comes after the checklist, so the lead has seen the whole record before changing an issue for it. **Refuted alternative:** Merge the two approve options into one while the offer shows, and put the offer in the free slot. The lead would answer one question instead of two. It lost because the exits would then differ between runs, and cutting lines would lose its own option.
- **D2 — A command makes the edit, and only with the approval the offer produced (#1191).** The apply step is a new command, separate from the amendment check. It writes only when given the approval code from the preview the lead saw. If the issues or wordings behind that code have changed in the draft, it writes nothing. The stage never edits epic or story text any other way. The amendment check stays read-only. **Why:** The edit must leave the rest of an issue unchanged byte for byte. A model rewriting a long issue body cannot guarantee that, and a command can be tested for it. The approval code ties the edit to what the lead read. Accepting an edited initiative context already works this way. **Refuted alternative:** Add an apply switch to the amendment check. That means one command fewer, and one reading of the draft. It lost because every run uses that check, and its value is that it can never write.
- **D3 — Only wording that matches character for character, exactly once, is replaced (#1191).** A change is applied only when three things hold on the freshly read issue. The new wording is not already there. The old wording appears exactly once, character for character. The old wording also appears exactly once when compared the way the amendment check compares, which ignores letter case and differences in spacing. All changes to one issue go in one edit. An issue whose resulting text would carry a drafting-time mark is not edited. **Why:** The amendment check is looser than an exact match, so the two can disagree. The check can report the old wording as present when it is wrapped across lines or differs in case, and an exact replacement cannot find it there. If the issue states the old wording twice in different case, replacing one copy would leave the other in force while the change reads as amended. Testing for the new wording first stops a repeated run from adding the same words twice, because a new wording often contains the old one. **Refuted alternative:** Find the old wording the way the amendment check does, and replace whatever text it finds. The check and the edit would then always agree, and wrapped text would be handled. It lost because the replaced text could include line breaks that are part of the issue's structure, or a differently cased sentence the record never quoted.
- **D4 — The command itself enforces ownership, in the preview and again before writing (#1191).** The epic owner is the account that opened the epic issue. The runner is the account GitHub reports for the credentials that would make the edit. They must be the same account. If either cannot be read, there is no offer and no edit. The epic's owner decides for all its stories, whoever opened a story and whichever repository holds it. **Why:** The rule protects an owner from someone else changing their scope. If only the stage's instructions enforced it, a skipped step would remove that protection. The second test covers an account switch between the offer and the edit. **Refuted alternative:** Allow anyone with write access to the epic's repository. That would help teams where one person files epics for another. It lost because write access is common in a team, and it would let a lead rewrite a colleague's scope.
- **D5 — Only this epic and its own stories can be edited (#1191).** An issue can be edited only if it is the epic itself, or one of the stories GitHub lists under the epic when the apply step runs. Issues are matched by repository and number together. The epic's decision record is never editable this way. A pending change that names any other issue stays a blocker for the lead. **Why:** Owning this epic says nothing about who owns another epic's text. Issue numbers repeat across repositories, so a number alone could select the wrong issue. **Refuted alternative:** none
- **D6 — Promised additions stay with the lead (#1191).** The stage never applies a change whose old wording is empty. It stays a blocker with its exact wording, as today. A lead who wants it applied can choose revise and have the record quote the neighbouring text as the old wording, and that text plus the addition as the new wording. **Why:** A promised change names its place only in free text, such as "criterion 4". Nothing exact says where the new words go, and the amendment check would report success wherever they landed. **Refuted alternative:** Append the wording to the end of the named section. It would clear additions with the same selection. It lost because the section name is not reliably stated, and a criterion placed in the wrong list still reads as amended.
- **D7 — After applying, the checkpoint starts again and the live issues decide what is cleared (#1191).** The stage restarts the checkpoint after every apply, including one that partly or wholly failed. For a change now found on its issue, the stage sets the dated amended status, and removes the check-added blocker and its "Resolve before approval" entry. Any trade-off moves to "Choices with trade-offs". For a change still pending, the stage updates the existing blocker instead of adding a second one. The checklist is built again. The run's saved source text is not refreshed. **Why:** What the edit reports and what the issue says can differ, and the approver relies on the issue. Cleared blockers must also leave the checklist, or the lead would be asked to keep or cut a risk that no longer exists. Refreshing the source text would let wording the model wrote count, within the same run, as something the lead had asked for. **Refuted alternative:** Trust the edit's own result and clear the blockers directly, saving one round of reads. It lost because a failed or overwritten edit could then read as amended.
- **D8 — The Codex version receives the shared text with no Codex-specific work (#1191).** The Codex version of the stage is generated from the same stage text, so it will carry the offer. This epic neither removes it there nor adapts or tests it in a Codex run. **Why:** Hiding the offer would itself be Codex work, which the epic puts out of scope. The command enforces ownership and approval whichever tool runs the stage. **Refuted alternative:** none

## Deviation Rationale

none

## Guarantee Evidence

- G1 — tested
- G2 — tested
- G3 — tested
- G4 — tested
- G5 — tested
- G6 — tested
- G7 — tested
- G8 — tested
- G9 — tested
- G10 — tested
- G11 — tested
- G12 — tested
- G13 — tested
- G14 — tested
- G15 — tested
- G16 — tested
- G17 — tested
- G18 — tested
- G19 — judged
- G20 — tested
- G21 — tested
- G22 — tested
- G23 — tested
- G24 — judged
- G25 — tested

## Waived Stories

none

## Deferred Scope

none
