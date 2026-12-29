---
title: "Ranked Pull Request Review"
aliases: ["code-review skill", "ranked review", "review finding ranking", "fix-now and follow-up groups", "four rating axes", "five finding groups", "in-parent group", "recommended verdict"]
touches: ["review-posting-gate", "component-mirror", "review-finding-origin"]
last_updated_by: "#1407"
status: active
verification: verified
---

# Ranked Pull Request Review

The code-review skill takes the findings of Claude Code's own review of a pull request and ranks them, so the author can tell which findings to fix in this pull request and which can wait. It adds no finding of its own and drops none. When Claude Code's review cannot be run, the skill names what is missing and reviews nothing itself.

## How It Works

The skill runs Claude Code's review on the pull request with any effort level the lead gave. It never passes that review's posting or fixing options. Before rating, it settles each finding's head line and whether that line came from the parent, the nearest open pull request this one contains.

Each finding is rated on probability, severity, fix effort and regression risk, on scales the skill fixes. A toolkit command then groups and numbers the rated findings and recommends a verdict. It refuses a rating off the scales, or a yes-or-no judgment that is not true or false. The five groups are tested in a fixed order: follow-up issues, in-parent, fix in this pull request, fix if the author agrees, then optional. A finding goes into the first group it matches. In-parent holds findings on lines the parent already has. The groups are listed as fix-now, if-agreed, optional, in-parent, then follow-up, and findings are numbered from 1 down the whole list. Inside a group they sort by severity, then probability, then lowest fix effort, and ties keep the review's order.

The lead sees the ranking before choosing any verdict. The skill changes no file in the pull request and opens no issue.

## Key Invariants

1. Every finding in the ranking came from Claude Code's review of that pull request, and every finding that review returned is in the ranking.
2. Every finding lands in exactly one group.
3. The same rated findings always get the same groups and the same numbers.
4. The line shown for a finding is its line at the pull request's head.
5. When the review returns no findings, the lead is told, the run ends, and nothing is posted.
6. When Claude Code's review cannot be run, nothing is reviewed and nothing is posted.
7. An in-parent finding never drives the recommended verdict. The verdict question and the posted review name any parent that a merge also brings in.

## Integration Points

- [review-posting-gate](review-posting-gate.md) — receives the ranking, the inline comments and the body-only findings once the lead chooses a verdict.
- [component-mirror](component-mirror.md) — installing writes this skill over a personal skill of the same name, because that name is in the Nexus-owned namespace.
- [review-finding-origin](review-finding-origin.md) — settles each finding's head line, whether the parent already has that line, and the earlier thread the ranking shows beside it.

## Decision Log

### 2026-10-16 — #918 — Findings come only from Claude Code's review, and the ranking rules ship fixed

The skill has no review logic of its own. Claude Code's review is maintained with Claude Code, and a second review written inside Nexus would drift from it until the two disagreed. Where that review cannot be run, the skill refuses rather than review the code itself; making it work with Codex's own review is the follow-up epic #922. The rating scales, group rules and numbering order are fixed in the skill, so two runs on the same pull request group and number a finding the same way and the author can compare reviews. The base is the lead's personal skill, with three approved changes: the High and Medium severity wording, a group order that puts every finding in exactly one group, and the order inside a group. Low and Negligible severity keep the personal skill's wording. The skill, not the executable, moves each finding to its head line, because the lead must see head lines before choosing a verdict, and the posting check catches a wrong move. The skill ships as a skill folder of the same name, so installing replaces the personal skill. Refuted alternatives: review instructions written into the skill, which duplicate a maintained capability; axis and group names only, with the values left to model judgment, which lets two runs disagree; and an executable command that maps base lines to head lines, which adds a second command for little gain.

### 2026-11-26 — #963 — The review is written for the pull request's author, and every scale value is defined

A check against the earlier personal code-review skill found bugs and gaps worth fixing. The review body now opens with the verdict, the finding that drives it, and which findings fit in this pull request. It then gives every finding with its four ratings, and the suggested order. Each inline comment says what goes wrong in a concrete case and how to fix it, or suggests an issue for a follow-up item. The skill never posts a one-click suggestion. Every value on the probability, fix effort and regression risk scales now has a definition, so two runs rate the same finding the same way.

### 2026-12-24 — #1080 — A command groups and numbers the findings

The group rules and the numbering order moved from the skill's text into a toolkit command, so the same ratings always give the same groups and the same recommended verdict. This replaces the statement in the #918 entry that those rules are fixed in the skill. The rating scales stay in the skill, and the model still rates each finding. The skill also records two yes-or-no judgments per finding: whether it needs a decision, and whether it is a judgment call. The command refuses a value for either that is not true or false. Refuted alternative: read anything other than true as false. A finding written with the text "true" would then be read as false and could land in fix-now instead of follow-up.

### 2026-12-29 — #1407 — Five groups, with the parent's findings in a group of their own

This entry overrides the four-group rule of decision record #921: its guarantee G7 and the group rules in its decision D2. That record stays as approved, and this page carries the current state. In a stack where every pull request has the same base, the diff also shows the parent's lines. A small change to the rating of such a finding could make the skill recommend blocking the wrong pull request. So those findings get their own group, in-parent. It is tested after follow-up and before fix-now, and listed between optional and follow-up. Merging the pull request also merges the parent's lines. The verdict question therefore gives the in-parent count and highest severity, and the lead can still request changes. Every finding still lands in exactly one group, and the same ratings still give the same groups and numbers.

Refuted alternative: keep four groups and ignore these findings only in the verdict. It is smaller, but the group name "Fix in this pull request" would then be false.

This page had no room for how a finding's origin is settled. The head-line move and the body-only mark moved to the review-finding-origin page, which also holds containment and the links to earlier threads. A link changes no rating, group, verdict or placement. Matching a finding to an earlier thread across a stack is not proven yet.
