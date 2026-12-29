---
name: nxs.code-review
description: Rank a pull request's review findings so its author knows what to fix now and what can wait. Runs Claude Code's own `/code-review`, moves each finding to its line at the head, rates it on probability, severity, fix effort and regression risk, and numbers it into one of four groups by fixed rules: fix in this pull request, fix if the author agrees, optional, follow-up issues. Once the lead chooses request changes, comment or approve, posts the ranking as one review through `nexus review-post`, with inline comments on changed lines and every other finding in the body; posts nothing without a verdict, when an inline comment would land on the wrong line, or when a body-only finding is on a changed line. Refuses, reviewing nothing itself, when Claude Code's review cannot be run. Changes no file and opens no issue.
---

# nxs.code-review

Rank the findings of one pull request's review, and post the ranking once the lead approves it.
The review itself is Claude Code's own `/code-review`. This skill adds the ranking and the posting:
it rates each finding, sorts it into one of four groups and numbers it, so the author can tell
which findings to fix in this pull request and which can wait.

**Finish line:** the posted review's link and counts; or the ranking, unposted, when the lead
chose not to post; or a refusal that names what is missing.

# User Input

```text
$ARGUMENTS
```

`$ARGUMENTS` is a pull request reference — a number, `owner/repo#N` or a pull-request URL —
optionally followed by an effort level: `low`, `medium`, `high`, `xhigh` or `max`. With no pull
request reference, stop and ask the lead for one.

Below, `<pr-number>` is its number and `<owner/repo>` its repository: from the reference, or from
the checkout when the reference is only a number (`gh repo view --json url --jq .url`). On a host
other than `github.com`, write `<owner/repo>` as `host/owner/repo`, and add `--hostname <host>` to
every `gh api` call.

# Scope

A run reads the pull request and the review. It changes no file in the pull request and opens no
issue. Follow-up items are only suggested, in the ranking's "Follow-up issues" group. It posts to
the pull request only in Step 8, through `nexus review-post`, after the lead chose a verdict in
this run.

# Step 1 — Run Claude Code's review

Run Claude Code's own `code-review` skill (`/code-review`) on the pull request reference, through
the Skill tool. Pass the pull request reference, and the effort level when the lead gave one,
unchanged. Never pass `--comment` or `--fix`, and never pass any other option the lead did not
give: posting happens only in this skill's own posting step, after the lead chooses a verdict.

Take the findings exactly as that review returned them, in the order it returned them. Each one
has a file, a line, a summary and the scenario in which it goes wrong. Add no finding of your own,
and do not review the code yourself. Drop no finding, merge none and split none: every finding the
review returned is one entry in the ranking.

## When the review cannot be run

If the `code-review` skill is not among the skills available in this session, or invoking it
fails, refuse. The refusal names what is missing — the `code-review` skill, or the error invoking
it returned — and says that nothing was reviewed and nothing was posted. Then stop. Review nothing
yourself, show no findings and post nothing: a review this skill wrote would not be Claude Code's
review.

# Step 2 — End on no findings

If the review returned no findings, tell the lead that Claude Code's review of the pull request
returned no findings, and end the run. A run with no findings ranks nothing and posts nothing.

# Step 3 — Move each finding to its line at the head

A finding's line can move between the commit the review read and the pull request's head. Resolve
the head commit once:

```bash
gh pr view <pr-number> --repo <owner/repo> --json headRefOid --jq .headRefOid
```

For each finding:

1. Write down its **expected text**: a short verbatim fragment of the code the finding names, as
   it sits on the flagged line.
2. Read the finding's file at the head commit (`gh api "repos/<owner>/<repo>/contents/<path>?ref=<head>" -H "Accept: application/vnd.github.raw"`).
3. If the expected text is on the flagged line, keep the line. Otherwise move the finding to the
   line where the expected text now sits — the occurrence nearest the flagged line. The line shown
   from here on is the line at the head. If the expected text is nowhere in the file, keep the
   flagged line and say so beside the finding; the posting checks refuse a comment whose text is
   not on its line.

Then read the pull request's changed lines, from the same place `nexus review-post` reads them:

```bash
gh api "repos/<owner>/<repo>/pulls/<pr-number>/files?per_page=100" --paginate --jq '.[] | {filename, patch}'
```

They are the lines each hunk of a file's `patch` adds or keeps as context on the head side. Mark
every finding whose line at the head is outside them as **body-only** — including a finding the
move put outside them. A finding in a file with no `patch`, or in a file that is not listed, is
body-only too. A body-only finding is carried in the review body, with no inline comment, because
GitHub accepts an inline comment only on a changed line.

# Step 4 — Rate, group and number

Rate each finding on the four scales below. Then let `nexus review-rank` put each finding in its
group and number it. The scales are fixed: apply them as written. The group rules and the numbering
order live in the executable, so the same rated findings always get the same groups and numbers.

## Rating scales

- **Probability** — how likely the failure is to happen: certain, high, medium or low. A finding
  that only happens on a developer machine rates lower than one that happens in CI.
  - **Certain**: it happens on every run, or is bound to happen over time.
  - **High**: common inputs or ordinary workflows hit it.
  - **Medium**: a plausible but uncommon action hits it.
  - **Low**: it needs unusual input, or an environment CI does not have.
- **Severity** — how bad it is when it happens:
  - **High**: data is lost, data or credentials are exposed, consumers break, or a check passes
    when it should fail.
  - **Medium**: a person is shown a wrong result that looks plausible, or a valid change is
    blocked.
  - **Low**: a loud false failure, or local-only confusion.
  - **Negligible**: performance or tidiness only.
- **Fix effort** — the work the fix takes: very low, low, medium or high.
  - **Very low**: a line or two.
  - **Low**: a small change plus a test.
  - **Medium**: changes to several functions, or new test fixtures.
  - **High**: restructuring, a new CI step, or a design decision.
- **Regression risk** — the chance the fix breaks something else: none, very low, low, medium or
  high.
  - **None**: the fix can change nothing beyond the flagged defect.
  - **Very low**: the fix changes behavior only on the path the finding names.
  - **Low**: the fix changes a path other code shares, and existing tests cover that path.
  - **Medium**: the fix changes behavior someone may rely on, or adds an escape hatch.
  - **High**: the fix can silently disable what it protects.

## Two judgments the rules need

Beside the four ratings, record for each finding:

- **needsDecision**: true when the fix needs a design or policy decision. Such a finding becomes a
  follow-up issue.
- **judgmentCall**: true when the fix's value depends on a judgment call. Such a finding is left to
  the author's agreement at the least.

## Group and number

Write the ratings to `.nexus/tmp/code-review-<pr-number>/ratings.json` as
`{ "findings": [ { "probability", "severity", "fixEffort", "regressionRisk", "needsDecision", "judgmentCall" } ] }`,
one entry per finding, in the order Claude Code's review returned them, with each value as the scale
names it (`very low`, not `very-low`). Then run:

```bash
nexus review-rank --ratings .nexus/tmp/code-review-<pr-number>/ratings.json
```

It prints each finding's `number` and `group` (`fix-now`, `if-agreed`, `optional`, `follow-up`),
the count per group, and `recommendedVerdict`. Use its numbers and groups as printed. On exit 1 it
names the finding and the value off the scale: fix that rating and run it again.

The groups are shown as **Fix in this pull request** (`fix-now`), **Fix if the author agrees**
(`if-agreed`), **Optional** (`optional`) and **Follow-up issues** (`follow-up`), in that order.

# Step 5 — Show the ranking

Show the lead the ranking: one heading per group, in the numbering order, each group listing its
findings by number. Leave out a group with no findings. For each finding show:

- its number and summary,
- its file and head line, with the **body-only** mark when it is outside the changed lines,
- its four ratings — probability, severity, fix effort, regression risk,
- one line on why it is in its group.

Below the groups, give the count of findings in each group and the count of body-only findings.

# Step 6 — The lead chooses the verdict

Recommend the verdict `nexus review-rank` printed as `recommendedVerdict`: **request changes**
when any finding in "Fix in this pull request" has high severity, and **comment** otherwise. Then ask the lead with `AskUserQuestion`. The question itself carries
the group counts, the body-only count and the recommendation, because text shown before the
question may not be displayed. The options are:

- **Request changes**
- **Comment**
- **Approve**
- **Do not post**

Mark the recommended verdict as recommended. The lead chooses. Without a verdict — the lead chose
"Do not post", or gave no answer — nothing is posted: end the run with the ranking unposted.

# Step 7 — Write the review

Write one review file at `.nexus/tmp/code-review-<pr-number>/review.json`, a JSON object with:

- `findings` — the number of ranked findings.
- `body` — the ranking, written for the pull request's author, in markdown, in this order:
  1. One or two sentences: the verdict, the finding that drives it, and which findings fit in this
     pull request. Say that each inline comment is tagged with its finding number, and that
     body-only findings are written out below.
  2. A table with one row per finding, by number: the finding, its file and head line with the
     **body-only** mark where it applies, and its probability, severity, fix effort and regression
     risk.
  3. `### Body-only findings`, when there are any. It carries each body-only finding in full: its
     file and head line, its ratings, and what goes wrong in a concrete case, then the fix.
  4. `### Suggested order` — the groups in the numbering order, leaving out an empty group. Each
     lists its findings by number, with one line on why each is in its group.

  Address the author ("if you agree"), not the lead.
- `comments` — one entry per finding location that is not body-only:
  `{ "finding": <number>, "path": <file>, "line": <head line>, "expectedText": <expected text>, "body": <comment> }`.
- `bodyOnly` — one entry per body-only finding: `{ "finding": <number>, "path": <file>, "line": <head line> }`.

Every finding appears in `comments` or `bodyOnly`, or both when it has locations of each kind.

Each comment's `body` starts with `**<short title>.**`, then what goes wrong in a concrete case,
then the fix in a sentence or two, then the finding's group. Leave the finding number out:
`nexus review-post` puts the tag in front. A finding in "Follow-up issues" says so and suggests
opening an issue for it, instead of a fix. No `suggestion` block: the comment says what to change,
and the author changes it.

# Step 8 — Post through `nexus review-post`

Hand the review and the lead's verdict to the posting command. It runs the checks before posting
and posts with no model judgment:

```bash
nexus review-post --pr <pr-number> --repo <owner/repo> --review .nexus/tmp/code-review-<pr-number>/review.json --verdict <request-changes|comment|approve>
```

On exit 0 it has posted; go to Step 9. Otherwise nothing was posted:

- **`second-review-unconfirmed`** — the lead already has a review on this head commit. Ask the lead
  with `AskUserQuestion` whether to post a second review. Only when the lead confirms, run the same
  command again with `--confirm-second` added. Otherwise end the run, unposted.
- **`comment-check-failed`** — an inline comment names a file not in the pull request, a line
  outside the changed lines, a file whose diff GitHub left out, or expected text that is not on its
  line. Show the lead every problem it listed, unchanged, and end the run. Do not move a line, drop
  a comment or retry.
- **`body-only-on-changed-line`** — a body-only finding is on a changed line, where it needs an
  inline comment. Show the lead every problem it listed, unchanged, and end the run. Do not add a
  comment or retry. It can be reported together with `comment-check-failed`: show both lists.
- **`post-uncertain`** — GitHub reported a failure, but a new review by the lead is on the head
  commit. Show the message and the review link it names, unchanged, and end the run. Do not run the
  command again: the review may already be posted.
- Any other stop — show its message unchanged and end the run.

# Step 9 — Report

Show the lead the posted review's link (`url`), the number of inline comments (`inlineComments`)
and, next to it, the number of findings carried only in the review body (`bodyOnly`), all as
`nexus review-post` printed them.
