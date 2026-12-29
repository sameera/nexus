---
title: "Review Posting Gate"
aliases: ["review post", "posting a ranked review", "checks before posting", "second review on the same head", "inline comment anchoring", "finding number tag", "body-only finding on a changed line"]
touches: ["ranked-review", "review-finding-origin"]
last_updated_by: "#1407"
status: active
verification: verified
---

# Review Posting Gate

A ranked review reaches the pull request only after the lead chooses request changes, comment or approve in the same run. A toolkit command then checks every inline comment and every body-only finding, and posts the review as one pull request review on the head commit, with no model judgment. Any failed check posts nothing.

## How It Works

The skill writes the ranking, one inline comment per finding location inside the changed lines, and the body-only findings into one review file. It hands that file and the lead's verdict to the posting command.

The command first confirms that every ranked finding is an inline comment or a body-only finding. It then reads the pull request at its head. Changed lines are the head-side lines of the diff hunks: added lines and the context lines around them. Each inline comment must name a file in the pull request, a line inside the changed lines, and expected text that is on that line at the head. A body-only finding must not be on a changed line, because the platform accepts an inline comment there. When the platform left out a file's diff, body-only findings in that file are not checked. The skill marks findings body-only from the same source of changed lines. The command lists every problem it finds.

When the lead already reviewed the same head commit, the command posts nothing unless the lead confirmed a second review. A posted review carries the ranking in its body and tags each inline comment with its finding number. The lead then sees the review link, the inline comment count and the body-only count.

## Key Invariants

1. Nothing is posted without the lead's verdict from the same run.
2. One bad inline comment posts nothing, and every problem is listed.
3. Every ranked finding is carried, as an inline comment or in the review body. A review file that leaves one out is refused.
4. A second review by the lead on the same head commit is posted only after the lead confirms it.
5. The same pull request state and the same review file always give the same result.
6. The finding-number tag on an inline comment is added by the command, never by the model.
7. One body-only finding on a changed line posts nothing, and every such finding is listed.

## Integration Points

- [ranked-review](ranked-review.md) — supplies the ranking, the inline comments and the body-only findings this gate checks and posts.
- [review-finding-origin](review-finding-origin.md) — marks findings body-only from the same source of changed lines, and this gate refuses a wrong mark.

## Decision Log

### 2026-10-16 — #918 — The checks and the posting run in the toolkit, and a finding outside the changed lines goes in the body

A check the model runs can pass silently, and the refusals here exist to stop exactly that. So the comment checks, the second-review check and the posting run in a toolkit command, written test-first and held to the coverage rule. The command also adds the finding-number tag, so tested code applies it. Claude Code's review can flag a line outside the changed lines, where the platform takes no inline comment. Requiring every finding inline would mean such a pull request could never get a review. So that finding is carried in the body and counted beside the inline comments, and the epic's first success metric was amended to promise inline comments only inside the changed lines. Changed lines include the context lines in each hunk, because the platform accepts a comment on exactly those lines. Refuted alternatives: a script inside the skill's own folder, which sits outside the tested libraries; making the lead remove an outside finding by name before posting, which hides real findings from the author; and counting only added lines as changed.

### 2026-11-26 — #963 — Closed pull requests are refused, dismissed reviews no longer count, and an uncertain post stops

A check against the earlier personal code-review skill found bugs and gaps worth fixing. The posting command now refuses a closed pull request. A dismissed review by the lead on the head commit no longer asks for a second-review confirmation, because it is no longer a review the author sees. An inline comment on a file whose diff the platform left out is named as that, not as a line outside the changed lines. When the platform reports a failed post but a new review by the lead is on the head commit, the command stops with that review's link, and the skill does not post again. That stop prevents a second copy of the same review.

### 2026-12-29 — #1407 — A body-only finding on a changed line stops the post

Before, a body-only finding on a changed line was posted without its inline comment and without a warning. The command now checks body-only findings too. It stops on one that is on a changed line and lists every such finding, beside any inline comment problems. A file whose diff the platform left out is not checked. The skill now reads the changed lines from the same source as the command. This overrides decision record #921 where its decision D4 and guarantee G11 say that the checks apply only to inline comments. That record stays as approved. This page now links to review-finding-origin, which marks findings body-only.
