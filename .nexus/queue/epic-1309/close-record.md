---
title: "Close Record: One tested command, nexus epic-file, files an approved epic draft"
epic: "#1309"
feature: "Epic Stage"
date: 2026-12-28
nexus_version: 1.59.0
analyze: ran 2026-12-28 @ dcb000130d546e2c328a29280a6d74adb0d166b1
record: "#1395"
record_hash: 7a115378c53c020f1c7a03004e218379a13301cf0e85208f64b9a2031e89ef50
range:
  - repo: sameera/nexus
    pr: 1396
    base: d74f5cd804c24f921c37a3041dc90969a039b3b6
    head: cd8f49cb55e0f888f01ba221fa33534a6186d764
story_ranges:
  - story: "#1311"
    ranges:
      - { repo: sameera/nexus, pr: 1396, base: d74f5cd804c24f921c37a3041dc90969a039b3b6, head: cd8f49cb55e0f888f01ba221fa33534a6186d764 }
  - story: "#1312"
    ranges:
      - { repo: sameera/nexus, pr: 1396, base: d74f5cd804c24f921c37a3041dc90969a039b3b6, head: cd8f49cb55e0f888f01ba221fa33534a6186d764 }
  - story: "#1313"
    ranges:
      - { repo: sameera/nexus, pr: 1396, base: d74f5cd804c24f921c37a3041dc90969a039b3b6, head: cd8f49cb55e0f888f01ba221fa33534a6186d764 }
  - story: "#1314"
    ranges:
      - { repo: sameera/nexus, pr: 1396, base: d74f5cd804c24f921c37a3041dc90969a039b3b6, head: cd8f49cb55e0f888f01ba221fa33534a6186d764 }
  - story: "#1315"
    ranges:
      - { repo: sameera/nexus, pr: 1396, base: d74f5cd804c24f921c37a3041dc90969a039b3b6, head: cd8f49cb55e0f888f01ba221fa33534a6186d764 }
  - story: "#1316"
    ranges:
      - { repo: sameera/nexus, pr: 1396, base: d74f5cd804c24f921c37a3041dc90969a039b3b6, head: cd8f49cb55e0f888f01ba221fa33534a6186d764 }
landed_check:
  - story: "#1311"
    result: unchanged
    prs:
      - { repo: sameera/nexus, pr: 1396, result: unchanged }
  - story: "#1312"
    result: unchanged
    prs:
      - { repo: sameera/nexus, pr: 1396, result: unchanged }
  - story: "#1313"
    result: unchanged
    prs:
      - { repo: sameera/nexus, pr: 1396, result: unchanged }
  - story: "#1314"
    result: unchanged
    prs:
      - { repo: sameera/nexus, pr: 1396, result: unchanged }
  - story: "#1315"
    result: unchanged
    prs:
      - { repo: sameera/nexus, pr: 1396, result: unchanged }
  - story: "#1316"
    result: unchanged
    prs:
      - { repo: sameera/nexus, pr: 1396, result: unchanged }
---

# Close Record: One tested command, nexus epic-file, files an approved epic draft

## Key Decisions

- **D1 — Few options, and one inputs file in the run folder (#1395).** The options are the four listed under Inputs. What takes judgment is in one inputs file in the run folder. A value is required only when the run needs it. **Why:** A repeat may have only the run folder, so what it needs must be there. Labels keyed by story title also do not fit well on a command line. **Refuted alternative:** One option for each value. It needs no file, and each value shows in the call. It lost because a repeat in a new process would not have them.
- **D2 — One structured result (#1395).** Every call returns one structured result, with a two-valued completion state and a separate statement of how the call ended. The result is written out before the run folder is removed. **Why:** #1310 writes its completion report from the result, so it must not have to read prose. A refusal or a stop must not look like a finished filing. **Refuted alternative:** Pass on the summaries the filers print. It lost because the caller would again interpret text from several tools.
- **D3 — Labels, and the stub's line and estimate, stay as inputs (#1395).** The caller may give labels for each story by title. A story without any is filed with only the filer's own marker. A label is accepted when `.nexus/config/issue-labels.yaml` declares it or the repository already has it. The filer creates a declared label that is missing, as today. Any other label, and the unplanned label, is refused before the first write. The command reads every page of the repository's labels itself, because the shared check reads only the first 200. When that read fails, an undeclared label is refused. The stub's one line and estimate are required when a stub is owed, and are not used otherwise. **Why:** The stage makes these choices today, and the creates have to match the stage's creates. #1310 keeps them in the stage. A later promotion reads the estimate and the line from the stub. The story filer checks labels only when it runs, after the epic exists, and by then the caller's file is fixed. **Refuted alternative:** Drop them and write a fixed sentence. The command would be smaller. It lost because issues would lose labels they get today, and a stub would not say what is still unbuilt.
- **D4 — Every body is prepared and checked before the first write (#1395).** The command prepares the epic body and every story body, and checks them for drafting marks, criterion IDs and references the batch cannot resolve, before any GitHub write. A story body is its section of the clean epic body, copied exactly, without its heading. Batch references are assigned from the ordering block. Titles and phrases such as "the third story" stay as written. **Why:** A fault found after the epic exists leaves a half-filed epic. The epic's smallest usable version line names stories by title in every filed epic, as the razor requires. **Refuted alternative:** Also turn "Story 2" into the issue number of the draft's second story. It lost because the same words can mean a story of another epic, and the wrong link would go unnoticed.
- **D5 — A selection belongs to the checklist the reviewer read, and is applied once (#1395).** The command and the printed checklist share one numbering. The whole selection is checked first, with closure read from the ordering block as drafted. The filing record is written next, and then the draft in one replacement. No selection, or an empty one, means the ticked set. The complexity is checked after the edit, and only when the story set changed. A repeat with the same selection, or with none, continues. A different selection is refused, unless nothing is filed and the draft was put back as the reviewer read it. If a checklist line was edited after that and nothing is filed, the same selection is refused too, and the caller repeats without one. **Why:** After the edit the same number names another line. Edits to the complexity, its drivers or a banner change no checklist line, so the stage can make them between two calls. **Refuted alternative:** Never edit the draft, and compute the filed set from the original on each call. It lost because the epic gate reads the draft, so it would judge stories that are not filed.
- **D6 — The caller can stop the command before the next GitHub write (#1395).** With the stop, the command applies the selection, runs every check, returns the result and ends. On a partly filed run it only reports what remains. **Why:** A wrong complexity already ends the run. When the story set changed and the complexity still fits, #1310 needs a place to run the epic gate before the first create. **Refuted alternative:** Always stop when the selection changed the story set. It lost because a plain approval often leaves stories out, so one call would often not file, against the first success metric.
- **D7 — Run state is kept apart, and approved content is fixed at the first write (#1395).** Run state lives in the filing record, and the draft receives only the issue numbers. From the first write on, the prepared bodies, the story order and the batch references are not derived again. A draft that records an epic without a filing record comes from today's stage, and it is continued. If the stage's ledger is there, its stories are matched by title and the missing ones are created. If the ledger is gone, the command reads the epic's children and matches them by exact title. It then creates missing stories only when that read succeeded, was complete, and showed no child except the epic's decision record. Any other child counts, whatever its marker. In every other case, a failed or partial read and a ledger entry that matches no story included, the command creates no story, names the missing titles and ends incomplete. The lead links the issue or corrects the title, and a repeat finishes. Such a run files no deferral stub unless the draft already records one. The result warns that left-out stories cannot be known, and this alone does not make the filing incomplete. **Why:** The draft's metadata is copied onto the epic issue, so run state there would be published. A batch reference depends on the story order, so a reference rebuilt from an edited draft could match a ledger entry of another story. The filer deletes its ledger only after a complete batch, and a failed parent link does not make a batch incomplete. So a missing ledger beside some children usually means that every story exists and one is not linked. A story whose type was never set does not read as a story, so the marker of a child cannot decide this. **Refuted alternative:** Derive everything from the draft on each repeat, as the stage does. It lost because an edit between two runs could file text nobody approved, or skip the wrong story.
- **D8 — Every created issue is recorded where a repeat finds it (#1395).** The feature issue, the stories and the stub are separate batches, and each keeps its ledger until the run folder is removed. The epic filer is not called for a draft that already records its epic. The story filer saves a new issue's number before it looks up the second identifier that dependencies need. A repeat after an interrupted promotion adopts the stub's issue only when it holds the body this run prepared. **Why:** The story filer deletes its ledger after a complete batch, so a stop before the stub would file every story again. Between creating an issue and saving its number, it also makes a GitHub call that it may retry. A repeat already fills in a missing identifier, so saving first is safe. A promotion replaces the stub's text and label in one edit, so without the last rule a stop just after it could not be continued. **Refuted alternative:** Leave the story filer as it is and accept the wider window. It lost because a stop during that lookup files the story twice.
- **D9 — Complete means confirmed on GitHub (#1395).** Before it reports complete, the command reads back that: **Why:** The filers only warn when one of these fails, and still report success. On a repeat the story filer never retries an issue type, and the epic filer is not called. A feature issue without its type is refused by the lookup and by the epic filer, so such a run could never be finished. The filers already treat a type that does not exist as a warning. Their shared type lookup gives the same empty answer for a failed query, so it cannot decide this, and it stays unchanged for its other callers. Without the design label, later stages treat the epic as one that needs no record. **Refuted alternative:** Make the filers fail when a link fails. It lost earlier for parent links, because every other batch would change.
- **D10 — The surrounding work uses the existing commands, each with its own test for done (#1395).** The command runs the existing feature lookup and files a feature issue only when one is owed. Which body names which asset is decided from the prepared bodies, before anything is attached. The decisions comment is posted only when no marked comment is on the epic, and not at all when the comments cannot be read. The README entry and the index row are added only when missing. A feature is new when it had no README the first time the run looked, and that answer is recorded. **Why:** After an attach the issue no longer holds the local path, so asking again would call an attached asset unnamed. A README written before a stop would make a new feature look old. **Refuted alternative:** Trust only the record of finished steps. It lost because a stop after the comment was posted and before that was recorded would post it twice.
- **D11 — The deferral stub comes from the recorded left-out stories (#1395).** The stub lists the asked-for stories of the draft that are not in the filed set, as recorded when that set was computed. It is filed after every story exists, in the shape the stage uses today and in the repository of the epic. Whether the floor applies is read from the promoted stub before its text is replaced, and recorded. **Why:** Applying a selection removes the left-out stories from the draft, and the promotion replaces the stub's text, so neither can be read afterwards. **Refuted alternative:** Let the caller pass the titles left out. It lost because a model would again copy text that code already knows.
- **D12 — #1316 keeps the repair that is already on main (#1395).** An unmatched word counts as a reference only when its prefix is in upper case, or when a story number follows the prefix. #1316 adds specs for its three criteria and changes no behaviour. **Why:** This rule landed on 2026-12-26, after the story was written, and it meets all three criteria. The existing specs do not cover "story-level". **Refuted alternative:** Count only references shaped like the batch's own. It lost because a mistyped reference of another shape would be filed as dead text without a report.
- **D13 — The stories go to the filer in groups that keep today's order (#1395).** The command walks the ordering block from the top and always takes the first story not yet placed whose blockers are placed. A new group starts only when the next story waits on one in the current group. For this epic the groups are #1311, then #1312 to #1316. Each group is one call of the filer, with only that group's work items in the story folder. Each file name carries the story's place in the walk, padded with zeros to one width for the whole draft, so that the names sort in the walk's order for any number of stories. All calls use the same folder, because the ledger's place follows it, and all pass `--keep-manifest`. The work items name no parent and no blocker, so these calls only create, and a reference to a later story is not judged yet. When a story of a group has no number afterwards, no further group and no stub is started. When all stories exist, one last call over the whole set links them, wires the blockers and resolves the references, and its report decides the step. **Why:** In one batch the filer goes on after a failed create, so a story could be created before one it waits on. The filer creates in the order of the file names, sorted as text, so an unpadded 10 would come before 2. The stage numbers those files by walking the ordering block. Grouping every unblocked story together would move an independent story forward and change today's order. **Refuted alternative:** Make the shared filer skip a story whose blocker has no number. It needs one call, and independent stories would still be filed. It lost because it changes what every other batch files after a failure, and only one further change to that filer is approved.
- **D14 — Separate repositories for epics and stories are refused (#1395).** Before anything else, the command resolves the repository for epics and the one for stories through the filers' own settings chain. Where that chain gives none, the repository is the current one, as GitHub's client names it. The two owner and name pairs are compared without regard to letter case. When they differ, or when one cannot be resolved, the command refuses, on a repeat and with the stop too. It has then edited no file and written nothing to GitHub. **Why:** The story filer looks up the epic's number in the story repository. The stories then stay unlinked, or are linked under an unrelated issue with the same number, whose body may be edited. #1394 records this fault. Comparing the settings as written would refuse a checkout that declares only one of the two, as this repository does. **Refuted alternative:** Two were weighed. The command could link the stories and rewrite the epic body itself, against the epic repository. Those teams could then use it at once, but it lost because it widens this epic and repeats work the filer does. The shared filer could be repaired here, which would also mend today's stage. It lost because it is a second change to that filer, it affects every caller, and it needs its own review in #1394.
- **Assets, the decisions comment, docs-tree navigation and the deferral stub are listed under `remaining`, and the run folder is kept.** (a decision stub the verdict on sameera/nexus#1396 confirmed). **Why:** #1313 and #1314 are not built in this commit, and a complete result would remove the state they need. **Refuted alternative:** Report complete once every issue exists.
- **The filing record is marked written before the epic filer is called, and unmarked when it returns with no epic number.** (a decision stub the verdict on sameera/nexus#1396 confirmed). **Why:** A stop during the create keeps the approved content, while a refused create still lets the lead correct the draft. **Refuted alternative:** Fix the content at the first attempt.
- **When a half-filed stage run has a story that may already exist, the command writes nothing and records nothing.** (a decision stub the verdict on sameera/nexus#1396 confirmed). **Why:** A repeat then matches again after the lead linked or renamed the issue. **Refuted alternative:** Record the match and keep a held list to re-check.
- **A continued run seeds the command's ledger with each filed story under both the command's ref and the stage's.** (a decision stub the verdict on sameera/nexus#1396 confirmed). **Why:** A body the stage filed may still hold its own ref, which the last filer pass then resolves. **Refuted alternative:** Seed the command's refs only and report such a ref as unresolved.
- **The parent-link warnings are no longer read from the filer's output; the children are read back from GitHub.** (a decision stub the verdict on sameera/nexus#1396 confirmed). **Why:** The read-back covers links that failed in an earlier process, which the output cannot. **Refuted alternative:** Keep reading the output and add the read-back for markers only.
- **`epic-file.inputs.json` holds `labels`, `statement` and `decisions`.** (a decision stub the verdict on sameera/nexus#1396 confirmed). **Why:** The record lists the values but names no keys. **Refuted alternative:** A nested `feature` object.
- **A path with an entry in the run's feature ledger is owned by the run, and is not put through the lookup.** (a decision stub the verdict on sameera/nexus#1396 confirmed). **Why:** The lookup refuses an issue that lacks its marker, which a repeat has to set first. **Refuted alternative:** Run the lookup and treat `not-a-feature` on the ledger's issue as a marker to set.
- **A continued run whose draft names no feature issue files none.** (a decision stub the verdict on sameera/nexus#1396 confirmed). **Why:** It would be created after the epic, against the order of creates. **Refuted alternative:** File it and edit the epic body to name it.
- **A stub line that is several lines, or holds a list mark, drafting mark or story reference, is refused before the first write.** (a decision stub the verdict on sameera/nexus#1396 confirmed). **Why:** It is the only free text in the stub body, which must hold no acceptance criteria and no batch reference. **Refuted alternative:** File the caller's text as written.
- **When the draft already records `deferral_link`, the command files no stub, needs no line or estimate, and reports that stub as filed earlier.** (a decision stub the verdict on sameera/nexus#1396 confirmed). **Why:** The stage records the number the same way, so a run it left half filed keeps its stub. **Refuted alternative:** Trust only the stub batch's own ledger.
- **The filing record keeps the draft as read; a draft equal to it gets the selection applied again, any other counts as applied.** (a decision stub the verdict on sameera/nexus#1396 confirmed). **Why:** It covers a stop before the edit and a put-back copy with one comparison, and stage edits to complexity or a banner stay allowed. **Refuted alternative:** An "applied" flag set after the edit, which a stop between the two would leave wrong.
- **A repeat without `--select`, after checklist lines were edited, removes the stories the edited draft no longer ticks.** (a decision stub the verdict on sameera/nexus#1396 confirmed). **Why:** Otherwise the epic body would hold a story that gets no issue. **Refuted alternative:** File the edited draft as it stands.
- **With `--stop-before-filing`, missing values and a complexity to derive are listed and the call succeeds; bad bodies and labels still refuse.** (a decision stub the verdict on sameera/nexus#1396 confirmed). **Why:** The stop exists so the caller can learn what to write before filing. **Refuted alternative:** Refuse, as the filing call does.
- **`feature_path` is asked for in a docs-tree repository also when the draft names no feature at all.** (a decision stub the verdict on sameera/nexus#1396 confirmed). **Why:** The stage names a feature for every epic it files, so such a draft is one whose answer was lost. **Refuted alternative:** Ask only when the draft names a feature without its path.
- **A story gone from the edited draft counts as left out, unless its unchanged text stands under a new title, and each new title answers for one story. When it cannot be told, the story is left out and a warning names both titles.** (a decision stub the verdict on sameera/nexus#1396 confirmed). **Why:** A rename would otherwise file a deferral stub for a story that is being filed. **Refuted alternative:** Compare titles only.
- **Each body is put through the shared rewrite with a stand-in address, and any link that still holds the path is refused.** (a decision stub the verdict on sameera/nexus#1396 confirmed). **Why:** It covers every form the attach leaves, a query or a path used as another link's label included, and cannot drift from it. **Refuted alternative:** Match only links that carry a fragment.
- **Without an answer from GitHub, closing the feature issue and posting the decisions comment are listed as "check whether to", and the navigation is read from the checkout.** (a decision stub the verdict on sameera/nexus#1396 confirmed). **Why:** Nothing in the run folder says whether they were done, and naming them as outstanding could be wrong. **Refuted alternative:** Record each finished step in the filing record.
- **When the filing record says nothing was written but the draft or the derived body records an epic, the record is set aside and the run is continued as one the stage started.** (a decision stub the verdict on sameera/nexus#1396 confirmed). **Why:** The command saves that it writes before it files an epic, so that epic is not its own, and the stage's ledger holds the stories already filed. **Refuted alternative:** Keep the record and merge the stage's ledger into it.
- **Replaces the entry above for children. Under its own filing record, the command reuses a child with a missing story's title and ignores every other child. An unmatched entry on the stage's ledger, and a failed read of the children, still hold the missing stories back.** (a decision stub the verdict on sameera/nexus#1396 confirmed). **Why:** Holding back on any unknown child broke the guarantee that a repeat creates each missing issue once, also when the stage had no part in the run. **Refuted alternative:** Hold back on every child the command did not file.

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
- G8 — named test passed at the head
- G9 — named test passed at the head
- G10 — named test passed at the head
- G11 — named test passed at the head
- G12 — named test passed at the head
- G13 — named test passed at the head
- G14 — named test passed at the head
- G15 — named test passed at the head
- G36 — named test passed at the head
- G37 — named test passed at the head
- G16 — named test passed at the head
- G17 — named test passed at the head
- G18 — named test passed at the head
- G19 — named test passed at the head
- G20 — named test passed at the head
- G21 — named test passed at the head
- G22 — named test passed at the head
- G23 — named test passed at the head
- G24 — named test passed at the head
- G25 — named test passed at the head
- G35 — named test passed at the head
- G26 — named test passed at the head
- G27 — named test passed at the head
- G28 — named test passed at the head
- G29 — named test passed at the head
- G30 — named test passed at the head
- G31 — named test passed at the head
- G32 — named test passed at the head
- G33 — named test passed at the head
- G34 — named test passed at the head

## Waived Stories

none

## Deferred Scope

none
