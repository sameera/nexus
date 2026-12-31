---
title: "Close Record: Every epic filed names its feature when features are issues"
epic: "#1430"
feature: "Landed Change Intake"
date: 2026-12-31
nexus_version: 2.3.0
analyze: ran 2026-12-31 @ d4ab0e4e3b2ff281183cf656af4f40fe7e5ede28
record: "#1435"
record_hash: 9b6aaf63a74018362580e0ccd07c65d8222bcebcb43af16cdfd4b35f4b1ed71b
range:
  - repo: sameera/nexus
    pr: 1437
    base: 3056f50bcf65ff42caf02a8d17ff509d98da051c
    head: 949bcc070f0e68e3966fabb646a6e002d4c24f2e
story_ranges:
  - story: "#1432"
    ranges:
      - { repo: sameera/nexus, pr: 1437, base: 3056f50bcf65ff42caf02a8d17ff509d98da051c, head: 949bcc070f0e68e3966fabb646a6e002d4c24f2e }
  - story: "#1433"
    ranges:
      - { repo: sameera/nexus, pr: 1437, base: 3056f50bcf65ff42caf02a8d17ff509d98da051c, head: 949bcc070f0e68e3966fabb646a6e002d4c24f2e }
landed_check:
  - story: "#1432"
    result: unchanged
    prs:
      - { repo: sameera/nexus, pr: 1437, result: unchanged }
  - story: "#1433"
    result: unchanged
    prs:
      - { repo: sameera/nexus, pr: 1437, result: unchanged }
---

# Close Record: Every epic filed names its feature when features are issues

## Key Decisions

- **D1 — Each follow-up has its own feature (#1435).** Each kept follow-up starts under the landed change's feature, and the lead can change it for each one. Every follow-up that is filed is an unplanned epic, however small the work. One with no feature is not filed. When the lead corrects the landed change's feature, the lines the lead has not set follow it. A feature typed for the landed change that has no issue gives the follow-ups an empty start. In a docs-tree repository nothing changes. **Why:** The lead settled that each follow-up names its own feature and that each one is filed as an unplanned epic. Most follow-ups belong to the change's own feature, so starting there saves typing. **Refuted alternative:** none
- **D2 — One gate, shown again after a change (#1435).** The gate lists the follow-ups as numbered lines and takes every change in one typed answer. After any change to a follow-up, or to the feature it follows, the gate is shown again and nothing is filed. A follow-up that approval would not file says so, with the reason. When the features cannot be listed, every follow-up shows as not filed, and the lead can decline and run intake again. A follow-up kept but not filed is named in the final report and not in the record. With no kept follow-up, the gate works as today. **Why:** Filing is irreversible. A correction to the landed change's feature can move several follow-ups, so an approval given in the same answer would cover lines the lead had not seen. **Refuted alternative:** One question per follow-up. Each answer would be a plain choice. It lost because the question tool limits how many choices it can show, and the lead would answer many prompts to change one line.
- **D3 — A new feature is named by the lead, checked before approval and filed first (#1435).** Only the lead names a new feature. The stage drafts its one-line statement from the follow-up unless the lead gives one, and the gate shows it. The feature lookup runs when the feature is named. If an issue already records that path, the gate shows that issue and none is filed. If the feature issue cannot be filed, for example because the repository lacks the issue type, the gate gives the reason and the follow-up shows as not filed. Two follow-ups that name one new feature share one feature issue. After approval the feature issue is filed and closed before any follow-up, with the commands `/nxs.epic` uses. **Why:** The lead settled that intake files a new feature as `/nxs.epic` does. Checking before approval avoids a refusal after it. **Refuted alternative:** Run the lookup only after approval, as part of filing. It needs fewer reads. It lost because the lead would approve a follow-up that then cannot be filed.
- **D5 — An approved intake is saved, and a repeat finishes it (#1435).** Intake takes the fingerprint of the pull request's body before it reads the body. At approval it takes the fingerprint again. When the two differ, it says so, drafts the record again and shows the gate again. Otherwise, before the first GitHub write, it saves the approved content in the checkout, with a fixed reference for each follow-up, the commit range and the fingerprint taken for the draft. If a step fails, the run stops, writes no entry and keeps the saved intake. A repeat, in the same or a new session, shows that content at the gate with the filed lines locked. The other lines can still be changed. When the live fingerprint or the range differs from the saved one, the repeat says so and drafts the record again from the live pull request. The list of follow-ups stays as saved. The entry carries the fingerprint taken for the draft, not a new one. Declining leaves the saved intake as it is. The saved intake is removed only after the entry is written. A failed related link, or a new feature issue that could not be closed, is reported and does not stop the run. A docs-tree repository keeps today's behaviour. **Why:** Today a repeat drafts the follow-ups again and numbers them by position, so one follow-up can be given another's issue. A feature issue can be found again on GitHub by its path. A follow-up's issue cannot. The drain trusts the fingerprint to say that the entry's reasoning came from the pull request as it stands. Older reasoning paired with a newer fingerprint would pass that check while being out of date. Taking the fingerprint first means it can only be older than the text that was read, and an older one is caught at approval. **Refuted alternative:** Give each follow-up a hidden key and find it through the pull request's back-references, as close does. It would work from any checkout. It lost because it needs new code to search and match, while the saved content needs none.
- **D6 — Where features are issues, follow-ups go to the epic repository (#1435).** Intake files its follow-ups and new features into the epic repository. Docs-tree repositories keep today's target. **Why:** A feature's list is read only from the epic repository. Today the batch goes to the story repository by default. When the two differ, a follow-up would not be listed. Its related link would be made on whatever issue has the same number in the epic repository. **Refuted alternative:** Keep today's target. The follow-ups would stay beside the stories. It lost because the feature's list would not show them, which is what this epic is for.
- **D7 — One rule in both filers decides what is an epic and whether it names a feature (#1435).** Both filers use the epic rule in the Mechanism, before their first write and also in a rehearsal. Where features are issues, an epic is refused when it declares no feature issue, or when its body reference does not give the same number. The refusal says which of the two is missing. A feature path alone does not count. In a batch, one such item refuses the whole batch, and every such item is named. If the features setting has an unsupported value, the refusal names that value. A missing reference is found from the settings and the item alone, so that refusal needs no GitHub call. **Why:** Every path that files an epic goes through one of the two filers, so close and the unplanned epic for left-out stories are covered without rules of their own. To tell which feature an epic belongs to, the list reads only the issue's text. An item that declares its feature to the filer and leaves it out of the text would be filed, linked and never listed. The unplanned label already decides what counts as an unplanned epic when a batch names a parent. The label also covers repositories that classify by type and declare no epic type. **Refuted alternative:** Have the filer add the missing line to the text itself. The batch would then not be refused. It lost because the filer would change text the lead approved, and every Nexus stage already writes the line.
- **D8 — The epic filing command asks for the missing feature before it writes (#1435).** Where features are issues, a draft with no feature name, path or issue is treated like any other missing value. The call ends refused, names the feature as the value to supply and writes nothing to GitHub. It may still save its own files in the run folder, as it does today. A draft whose feature issue is in another repository is refused at the same point, also when it gives a feature name and path. This is the same for a new epic and for an unplanned epic's issue. With the option to stop before filing, the missing feature is listed. A draft that gives the feature's name and path still counts as naming one, because the command finds or files the feature issue before the epic. Guarantee G28 of #1395 still holds as written: it forbids writing a feature folder, page or index row, and says nothing about accepting a draft with no feature. The existing test that cites it and expects such a draft to be filed changes to expect the refusal, and cites G18 of this record. **Why:** The command already reports a half-named feature this way, and the stage already acts on that report. **Refuted alternative:** Leave the refusal to the epic filer. It needs no change here. It lost because the command publishes assets before it calls that filer, so something would already be written.
- **D9 — A run half filed before this ships finishes without its deferral stub (#1435).** If such a run already filed its epic without a feature, or with one in another repository, a repeat finishes everything except the unplanned epic for the left-out stories. The result names those stories and gives the missing feature as the reason. If the epic does not exist yet, the command reads the draft again and refuses it as in D8. **Why:** Approved text is fixed once filing starts, so the lead could not add the feature by editing the draft. Without this rule the run could never complete. **Refuted alternative:** File that one unplanned epic without a feature. It would keep the scope on GitHub. It lost because it files the kind of epic this epic removes.
- **D10 — `/nxs.epic` asks for a feature when its source names none (#1435).** When a promoted unplanned epic or a discovery names no feature issue, `/nxs.epic` asks the feature question it already has, at the point where it asks it for a typed intent. A source that gives only a feature path keeps that path as the answer, and the feature lookup finds or files its issue, as today. A feature issue in another repository counts as none. When the source names a feature, nothing is asked, as today. **Why:** Unplanned epics without a feature exist and are not repaired. Today the stage treats a promoted one as already having a feature. With D8, the lead would approve the draft and then be refused. **Refuted alternative:** Refuse such an unplanned epic at the start and have the lead edit its issue. It needs less text. It lost because the stage already has the question.
- **D11 — Close stops before it creates anything (#1435).** Close checks after its gates and after it has found the scope an earlier run filed, and before it creates the worktree. It stops only when scope is still to be filed. Close reads the epic's feature the way the feature's list does, from the hidden planning block or the Meta line, and applies D13. The message says that the epic must name a feature. The remedy names the command that lists the features, prints the exact text to add to the epic's body and says to run close again. When the epic has a hidden planning block, the text is the one line and where it goes, or the line to replace when it points at another repository. When the epic has no such block, the text is the whole block to append. **Why:** The lead chose to stop before writing. An epic filed by hand has no hidden planning block, and a remedy that names only a line inside one would leave its lead with nowhere to put it. **Refuted alternative:** Report the missing feature together with the other gate stops. The lead would see everything at once. It lost because close would have to look for already filed scope even when a gate has failed.
- **D12 — The decision review files epics only through the filers (#1435).** `/nxs.decision-review` files a new unplanned epic with the batch filer and a new planned epic with the epic filer, in the issues repository it already resolved. It never creates an epic directly. The draft gate shows each new epic's feature, which starts as the reviewed epic's feature, and the lead can change it. Each new epic's text carries its feature issue, as D7 requires. Its draft gives no type of its own, so the configured epic type applies. When no existing feature fits, the review files no epic for that item and says to plan it with `/nxs.epic`. **Why:** The filers hold the refusal, so the rule does not depend on the stage's text alone. **Refuted alternative:** Keep direct creation and tell the stage to add the feature. It needs fewer steps. It lost because nothing would refuse when the instruction is missed.
- **D13 — A feature issue counts only when it is in the epic repository (#1435).** Both filers, the epic filing command and close read a feature reference in the same way. One that spells out the epic repository, as `owner/repo#N` or as a link, is accepted and shortened to the plain number. The body reference of each issue they file is shortened too. The epic filing command shortens the reference in the approved content before it saves that content, so a repeat compares the issue with the text that was filed. One that points at another repository counts as naming no feature, so the filers refuse the epic and close stops. The refusal says that the reference points at another repository. Repository names are compared without regard to case. When no epic repository is configured, telling whether a spelled-out reference points at it takes one read of the checkout's own repository. If that read fails, the epic is refused. Items that are not epics keep today's reading. Close does not edit the body of the epic it closes. Build note: a filing record saved before this ships is not shortened when it is loaded, because an interrupted promotion may already have put the long form on its issue. The comparison with the issue accepts that saved content as it was saved, or with the reference shortened. **Why:** The feature's list and planning read only the plain number, against the epic repository. The filers accept other forms today, so an epic could name a feature and be missing from its list. The scope close defers from it would be missing too, and `/nxs.epic` could not plan it later. **Refuted alternative:** Make the list and planning read references to other repositories. Every reference would then work. It lost because features are listed and filed only in the epic repository, so each reader would need a second repository to look in.
- **`.nexus/tmp/saved-intake/<owner>-<repo>-<n>/`, with the filer's own kept ledgers as the record of filed numbers.** (a decision stub the verdict on sameera/nexus#1437 confirmed). **Why:** A folder not named `intake-<n>` can never be drained as an entry, and the ledgers already make a batch repeat-safe. **Refuted alternative:** A saved file inside `.nexus/tmp/intake-<n>/`.
- **At a follow-up line it is a new feature, shown as new before approval.** (a decision stub the verdict on sameera/nexus#1437 confirmed). **Why:** The gate is shown again, so a typing mistake is visible before anything is filed. **Refuted alternative:** Require a `new` keyword and leave the line unchanged otherwise.
- **The epic rule reads `epic-repo` (or `issues-repo`), else the `--issues-repo` target, else the checkout.** (a decision stub the verdict on sameera/nexus#1437 confirmed). **Why:** Close, intake and the deferral stub pass the epic repository through that flag. **Refuted alternative:** Ignore the flag and always read the checkout when no setting names a repository.
- **The epic resolver reports `planningBlock` beside the resolved epic.** (a decision stub the verdict on sameera/nexus#1437 confirmed). **Why:** The rebuilt markdown has frontmatter either way, and the printed remedy differs. **Refuted alternative:** A second read of the epic's body in close.

## Deviation Rationale

none

## Named-Test Results

- G1 — named test passed at the head
- G2 — named test passed at the head
- G4 — named test passed at the head
- G15 — named test passed at the head
- G5 — no named test result shown
- G6 — no named test result shown
- G7 — named test passed at the head
- G9 — named test passed at the head
- G10 — named test passed at the head
- G12 — named test passed at the head
- G13 — named test passed at the head
- G14 — named test passed at the head
- G34 — named test passed at the head
- G36 — named test passed at the head
- G16 — named test passed at the head
- G17 — named test passed at the head
- G18 — named test passed at the head
- G19 — named test passed at the head
- G35 — named test passed at the head
- G20 — named test passed at the head
- G21 — named test passed at the head
- G22 — named test passed at the head
- G23 — named test passed at the head
- G28 — named test passed at the head
- G37 — named test passed at the head
- G24 — named test passed at the head
- G25 — named test passed at the head
- G26 — named test passed at the head
- G27 — named test passed at the head
- G29 — named test passed at the head
- G30 — named test passed at the head
- G31 — named test passed at the head
- G32 — named test passed at the head
- G33 — named test passed at the head

## Waived Stories

none

## Deferred Scope

none
