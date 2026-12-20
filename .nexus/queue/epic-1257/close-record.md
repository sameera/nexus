---
title: "Close Record: nexus implement finishes a run when the test suite is flaky"
epic: "#1257"
feature: "Unattended Epic Implementation"
date: 2026-12-19
nexus_version: 1.47.0
analyze: ran 2026-12-19 @ bba5992ed8a8b09d0f83c56c3bf10dcb62ebcecc
record: "#1267"
record_hash: a1ad6f46710e48435477b2d35131eb11c320c9ac75220afa7825bae6288d407c
range:
  - repo: sameera/nexus
    pr: 1268
    base: ddb7d01d05459373454debddad6a0c43f41bafbd
    head: 0334e002c57c83525756b4a681b9c58b5974d9b4
story_ranges:
  - story: "#1258"
    ranges:
      - { repo: sameera/nexus, pr: 1268, base: ddb7d01d05459373454debddad6a0c43f41bafbd, head: 0334e002c57c83525756b4a681b9c58b5974d9b4 }
  - story: "#1259"
    ranges:
      - { repo: sameera/nexus, pr: 1268, base: ddb7d01d05459373454debddad6a0c43f41bafbd, head: 0334e002c57c83525756b4a681b9c58b5974d9b4 }
landed_check:
  - story: "#1258"
    result: unchanged
    prs:
      - { repo: sameera/nexus, pr: 1268, result: unchanged }
  - story: "#1259"
    result: unchanged
    prs:
      - { repo: sameera/nexus, pr: 1268, result: unchanged }
---

# Close Record: nexus implement finishes a run when the test suite is flaky

## Key Decisions

- **D1 — One retry rule at all four suite points (#1267).** Every suite point uses the same rule: run the full suite, and after a failure run it again, at most two more times. Only a suite that ran and failed is retried. The run stops at once, as today, when the suite cannot be run at all, when the test run refuses because of a wrong head or an unclean checkout, or when its result cannot be posted. **Why:** The question is the same at each point: does the failure repeat? One rule gives the lead one behaviour to learn. A refusal is not a test failure. The implement-fix-loop page already rejected retrying a head mismatch, because retries would hide a real one. **Refuted alternative:** Run only the failed tests again. It is much faster on a long suite. It lost because the test command is one string the lead declares, so the command cannot pick tests from it. A test that fails only because of test order would also pass when run alone.
- **D2 — Three failures are sorted by the tests each attempt names (#1267).** The command compares the full lists of failing tests, matching on test name and reported file. The three endings are those in the Mechanism table. An unfinished suite counts as not saying which tests failed, even with a partial report. **Why:** The same name can exist in two files, so a name alone is not enough. A partial report cannot show what would have failed later, so it cannot support the claim that no test failed every time. **Refuted alternative:** Match on the test name alone. It still works when a runner reports the file differently between attempts. It lost because two different tests with one name would be reported as one real failure.
- **D3 — Each analyze round posts one result, from the last attempt (#1267).** The command posts one result per analyze round, after the last attempt, in today's form. Earlier attempts appear only in the output, apart from the flaky line D7 adds. The retries belong to `nexus implement`. The test-run command a lead runs by hand still runs the suite once and posts that run. **Why:** Analyze reads the newest result for the head, and the last attempt decides whether the run goes on. A test that failed in all three attempts also failed in the last one, so a real failure is still on the pull request. Analyze also dates a failing guarantee from the earliest failing result for the head. A posted early attempt could give it a date from a failure that was later excused. **Refuted alternative:** Post every attempt. The pull request would then keep a lasting record of each flake. It lost because it adds up to three comments per round, affects the failure date, and goes against the epic's assumption that attempts are shown only in the output.
- **D4 — A story's commit is not excused for a flake in its own files or one that cannot be traced (#1267).** When a story's suite passes only on a retry, the command looks at every earlier failure. Any failure in an own file fails the check. Any failure that is not traced, or any unnamed attempt, also fails it. The rule is the same after a story session and for an unpublished story commit on a resumed run. Each commit is compared with its own changes only. A follow-up commit is exempt, and its flakes are named and excused. **Why:** A flake in a file the story changed may be a defect the story added. A failure with no file cannot be shown to be outside the story. The epic limits the rule to a story's commit. **Refuted alternative:** Apply the rule to follow-up commits too. It would catch a flaky test added by an unpublished fix. It lost because no story can be rebuilt for such a commit, so each flake would need a manual repair.
- **D5 — Every failed attempt counts when deciding what happens to the commit (#1267).** Today's rule stays, applied to the failures of all attempts together. Right after a story is built, a commit that fails the suite check is kept only when every failed attempt is a naming attempt and every failing test in any of them is traced to a file the commit did not change. Every other failed commit is set aside, a flaky one included. On a resumed run, a story commit that fails is set aside whichever file failed, and a failing follow-up commit leaves the branch as it was. Both are today's behaviour. **Why:** #1259 says what happens to the commit does not change. Today's rule sets work aside when in doubt, and counting every attempt keeps it that way. **Refuted alternative:** Use only the tests that failed in all three attempts. More commits would be kept, which saves rebuilding stories. It lost because it would keep a commit whose own test had failed once, which the story check itself does not excuse.
- **D6 — The checkout is restored before each retry (#1267).** Before another attempt, the command discards every uncommitted change the failed attempt left, new files included, and confirms the checkout is at the tested commit. Files that git ignores are left alone. If it cannot restore the checkout, the run stops and says so. A story's commit is then set aside. **Why:** #1258 AC1 requires the same commit. A failing suite often skips its own cleanup. The checkout is already confirmed clean before the first attempt at every suite point, so only the suite's own leftovers are removed. **Refuted alternative:** Stop when a failed attempt leaves changes, as happens today after a passing suite at the base commit. It deletes nothing and shows the lead the untidy test. It lost because the failures that need a retry are the ones most likely to leave files behind.
- **D7 — The flaky tests a retry excused are named in the pull request's status section (#1267).** The command keeps every flaky test a retry excused in the run, with its suite point and commit. Once the draft pull request exists, one line of its status section names them. A flaky test excused before the pull request opened is written when it opens. Every later rewrite of the status section carries the line forward, and a re-run adds to the line the pull request already shows. The line is written outside any agent stage, and it is not a test-run result, so analyze reads nothing from it. **Why:** Nobody watches the output of an unattended run. Without the line, a test that a guarantee names can fail once, pass on a retry, and reach the pull request marked tested, with no trace the lead can see. The lead chose this answer when the record was revised. **Refuted alternative:** Stop the run when a flaky test is one that a guarantee names, so that it never earns a tested mark. It keeps every attempt in the output only. It lost because it widens #1259's rule to the run before an analyze round, against the epic's assumption that a flaky test there does not stop the run.
- **testRun runs runTestRun with post false; a postResult dep posts the last attempt's body** (a decision stub the verdict on sameera/nexus#1268 confirmed). **Why:** The command cannot know an attempt is the last until it sees the outcome **Refuted alternative:** Post every attempt and rely on analyze reading the newest
- **restore runs git reset --hard and git clean -fdq, never -x** (a decision stub the verdict on sameera/nexus#1268 confirmed). **Why:** Discards new files a failed attempt left and keeps ignored caches, as D6 says **Refuted alternative:** git clean -x, which would also wipe ignored build caches
- **On a resumed run the story check diffs the commit against good, the previous commit in the chain** (a decision stub the verdict on sameera/nexus#1268 confirmed). **Why:** Each commit is judged on its own changes only **Refuted alternative:** Diff against sha^, which needs a new dependency method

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
- G21 — tested
- G15 — tested
- G16 — tested
- G17 — tested
- G18 — tested
- G19 — tested
- G20 — tested

## Waived Stories

none

## Deferred Scope

none
