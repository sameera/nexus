---
title: "Close Record: Landed Changes Appear on Their Feature"
epic: "#1192"
feature: "Landed Change Intake"
date: 2026-12-14
nexus_version: 1.39.2
analyze: ran 2026-12-14 @ 2e264c5f9c0026011ecf0ae7f7418b33c721edf4
record: "#1197"
record_hash: a6d3c527b8d3d5a0f995fe5d1780677fc2bb7c17e23dba822a37d230f937391f
range:
  - repo: sameera/nexus
    pr: 1226
    base: b91618087510c9af721e481a52370c5e1fc99c4a
    head: 71620a91f45ff6e136a9c0195cf0c0adcefd2ce2
  - repo: sameera/nexus
    pr: 1228
    base: 71620a91f45ff6e136a9c0195cf0c0adcefd2ce2
    head: 7b369c6c660cd2eb4b99753ee4992427104b162d
story_ranges:
  - story: "#1193"
    ranges:
      - { repo: sameera/nexus, pr: 1226, base: b91618087510c9af721e481a52370c5e1fc99c4a, head: 71620a91f45ff6e136a9c0195cf0c0adcefd2ce2 }
      - { repo: sameera/nexus, pr: 1228, base: 71620a91f45ff6e136a9c0195cf0c0adcefd2ce2, head: 7b369c6c660cd2eb4b99753ee4992427104b162d }
  - story: "#1194"
    ranges:
      - { repo: sameera/nexus, pr: 1226, base: b91618087510c9af721e481a52370c5e1fc99c4a, head: 71620a91f45ff6e136a9c0195cf0c0adcefd2ce2 }
      - { repo: sameera/nexus, pr: 1228, base: 71620a91f45ff6e136a9c0195cf0c0adcefd2ce2, head: 7b369c6c660cd2eb4b99753ee4992427104b162d }
  - story: "#1195"
    ranges:
      - { repo: sameera/nexus, pr: 1226, base: b91618087510c9af721e481a52370c5e1fc99c4a, head: 71620a91f45ff6e136a9c0195cf0c0adcefd2ce2 }
  - story: "#1196"
    ranges:
      - { repo: sameera/nexus, pr: 1226, base: b91618087510c9af721e481a52370c5e1fc99c4a, head: 71620a91f45ff6e136a9c0195cf0c0adcefd2ce2 }
      - { repo: sameera/nexus, pr: 1228, base: 71620a91f45ff6e136a9c0195cf0c0adcefd2ce2, head: 7b369c6c660cd2eb4b99753ee4992427104b162d }
landed_check:
  - story: "#1193"
    result: unchanged
    prs:
      - { repo: sameera/nexus, pr: 1226, result: unchanged }
      - { repo: sameera/nexus, pr: 1228, result: unchanged }
  - story: "#1194"
    result: unchanged
    prs:
      - { repo: sameera/nexus, pr: 1226, result: unchanged }
      - { repo: sameera/nexus, pr: 1228, result: unchanged }
  - story: "#1195"
    result: unchanged
    prs:
      - { repo: sameera/nexus, pr: 1226, result: unchanged }
  - story: "#1196"
    result: unchanged
    prs:
      - { repo: sameera/nexus, pr: 1226, result: unchanged }
      - { repo: sameera/nexus, pr: 1228, result: unchanged }
waivers:
  - { repo: sameera/nexus, pr: 1226, cause: finding, id: F7, severity: high, author: sameera, url: "https://github.com/sameera/nexus/pull/1226#issuecomment-7683524582" }
---

# Close Record: Landed Changes Appear on Their Feature

## Key Decisions

- **D1 — Record a landed change where the repository already shows its features (#1197).** In docs mode the feature page gains a change line, and that line is part of the distillation PR. In issue mode the feature issue gains a change comment, and no feature page is touched. **Why:** Each repository has one place where a lead reads a feature. The page line is a tracked change, so it gets the same review and the same merge as the concept pages. **Refuted alternative:** Write nothing, and have a command list landed changes on request, as epics are listed. It stores no second copy that can go stale. It lost because the entry is deleted after the drain, so nothing would be left to list from.
- **D2 — One deterministic command finds the feature, checks for a repeat and writes (#1197).** The feature recorder does the lookup, the repeat check, the change line and the change comment. The stage decides only when to call it. If the installed toolkit is too old to have the command, the change is reported as not recorded and the drain continues. **Why:** "Never twice" and "only on a real feature" are exact rules. A command can be tested against them. Instructions that a model follows cannot. **Refuted alternative:** Let the stage edit the page and post the comment itself, as epic planning does for its own line on the page. That needs no new command. It lost because epic planning writes once for an issue it just filed, while a drain can repeat and must find its own earlier record.
- **D3 — On a feature issue, each change is one comment (#1197).** The change is shown as one comment per change. The text of the feature issue is never edited, and its state is never changed. **Why:** The issue's text holds the hidden record that the feature listing reads. A comment cannot damage that record or overwrite a lead's edit. GitHub accepts a comment on a closed issue without reopening it. GitHub's related-issue link, which epics use, joins issues only, and most landed changes are pull requests. **Refuted alternative:** Keep a `## Changes` list in the issue's text. It is better for reading, because all changes sit in one place and match the docs page. It lost because every drain would rewrite text that people and the listing also depend on, and a bad write could remove the feature from the listing.
- **D4 — Link the recorded reference, written in full, and use it as the repeat key (#1197).** Both surfaces link the recorded reference, whether it is a pull request or an issue. The visible link text is always the full owner, repository and number. The same value decides whether the change is already there. The check compares the whole reference, so number 12 never matches number 123. **Why:** The provenance-reference page's invariant 6 and the fix-lane page's invariant 2 both say a pull request is never substituted for the issue the lead named. The entry for such a fix also stores no pull request number. The full form also keeps the feature migration safe, because the migration reads every short issue link on a feature page as an epic number. **Refuted alternative:** Link the pull request that closed the named issue, as the criterion first said. It takes the reader to the code in one step. It lost because it makes the swap both pages forbid, and it needs a GitHub lookup that can return no pull request or several.
- **D5 — Post to the feature issue only after the distillation PR is open (#1197).** The feature is looked up before the checkpoint, so a mismatch shows there. The comment is posted only after the distillation PR exists. A failed lookup or a failed post never stops the run. **Why:** A declined or stopped run then has nothing to undo on GitHub. A GitHub failure on the feature issue cannot cost the lead the distillation PR. **Refuted alternative:** Post after the distillation PR merges. The issue would then never show a change before its concept pages were reviewed. It lost because no stage runs at that merge, and the epic already accepts that a landed change stays on its feature issue when the PR is closed unmerged.
- **D6 — Intake settles the feature at its existing gate (#1197).** Intake looks for existing features that the pull request identifies. In issue mode it uses the rule `/nxs.fix` already has: exactly one of the issues the pull request links is a listed feature. Both lanes then share that one rule. In docs mode, a feature is identified when the pull request description, or an issue it links, names that feature's folder or its exact name. With exactly one, the gate states it as a fact with its source. With several, the gate offers those. With none, or when the listing fails, the lead may name one or leave it empty. A typed name that matches no existing feature is recorded as typed, and the gate says that it matches none. **Why:** The lead already stops at this gate, so no second stop is needed. A shared rule keeps the two lanes from drifting apart. **Refuted alternative:** Infer the feature from the changed files or the topic of the diff. It would identify a feature far more often. It lost because the gate would then present a guess as a fact.
- **D7 — Follow-ups carry the settled feature in the form planning already reads (#1197).** Each kept follow-up gets the same feature line, and the same feature issue line when there is one, as a stub filed by epic planning. The line holds the feature's recorded path, not its name. When the settled name matches no existing feature, the path is formed the way epic planning forms it for a new feature. Planning itself is not changed. **Why:** Planning a stub already takes the feature from those lines and does not ask. The existing filer also links the follow-up to its feature issue. **Refuted alternative:** none

## Deviation Rationale

- **Departs from record #1197 G13 — sameera/nexus#1226 DV2.** plainTitle removes :// and www. first and the other characters after, so a title can rebuild a URL: 'https:/~/example.com' comes out as 'https://example.com' and 'w~ww.example.com' as 'www.example.com'. GitHub's renderer turns both into live links in the change line and the change comment. Confirmed by running the function from this head and rendering its output. Commit SHAs, GH-<n>, CVE and GHSA IDs also link, and some invisible characters pass through. **Why:** fixed on main by #1228, which shows change titles as code text **Accepted by:** @sameera (https://github.com/sameera/nexus/pull/1226#issuecomment-7683412120)
- **Departs from record #1197 G18 — sameera/nexus#1226 DV3.** When the epic repository is not the checkout's own, intake writes the follow-up's feature issue as owner/repo#N, while an /nxs.epic stub always writes #N (#1196 AC1). The stub reader does not parse the qualified form: 'feature-issue lookup --named' exits 2 on it, which stops planning, and 'feature-issue stubs' leaves the follow-up out of its feature. Repositories whose epic repository is the checkout's own are not affected. The stub template's trailing comments also break both readers when copied. **Why:** fixed on main by #1228, which writes the follow-up's feature issue as a bare #N **Accepted by:** @sameera (https://github.com/sameera/nexus/pull/1226#issuecomment-7683412120)

## Guarantee Evidence

- G1 — tested
- G2 — tested
- G3 — tested
- G7 — tested
- G4 — tested
- G5 — tested
- G6 — tested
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
- G19 — tested
- G20 — tested
- G21 — tested
- G22 — tested
- G23 — tested
- G24 — tested
- G25 — tested
- G26 — tested

## Waived Stories

none

## Deferred Scope

none
