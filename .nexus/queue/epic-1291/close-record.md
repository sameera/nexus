---
title: "Close Record: A regression eval suite over the behaviours #746 preserves in /nxs.epic"
epic: "#1291"
feature: "Epic Stage"
date: 2026-12-24
nexus_version: 1.54.0
analyze: ran 2026-12-24 @ a01268da2662d8a082418ad09d5f41f4967870ed
record: "#1344"
record_hash: 15bcf55ea5471019ccd55ab1fb17a740220228e196c515a7b8ceed072a511c75
range:
  - repo: sameera/nexus
    pr: 1347
    base: a11b266098ec0e9598830246da1f13e73843a23b
    head: 366accf04a09c391fd4e0632af2b3a5b3890321d
story_ranges:
  - story: "#1293"
    ranges:
      - { repo: sameera/nexus, pr: 1347, base: a11b266098ec0e9598830246da1f13e73843a23b, head: 366accf04a09c391fd4e0632af2b3a5b3890321d }
  - story: "#1294"
    ranges:
      - { repo: sameera/nexus, pr: 1347, base: a11b266098ec0e9598830246da1f13e73843a23b, head: 366accf04a09c391fd4e0632af2b3a5b3890321d }
  - story: "#1295"
    ranges:
      - { repo: sameera/nexus, pr: 1347, base: a11b266098ec0e9598830246da1f13e73843a23b, head: 366accf04a09c391fd4e0632af2b3a5b3890321d }
  - story: "#1296"
    ranges:
      - { repo: sameera/nexus, pr: 1347, base: a11b266098ec0e9598830246da1f13e73843a23b, head: 366accf04a09c391fd4e0632af2b3a5b3890321d }
  - story: "#1297"
    ranges:
      - { repo: sameera/nexus, pr: 1347, base: a11b266098ec0e9598830246da1f13e73843a23b, head: 366accf04a09c391fd4e0632af2b3a5b3890321d }
landed_check:
  - story: "#1293"
    result: unchanged
    prs:
      - { repo: sameera/nexus, pr: 1347, result: unchanged }
  - story: "#1294"
    result: unchanged
    prs:
      - { repo: sameera/nexus, pr: 1347, result: unchanged }
  - story: "#1295"
    result: unchanged
    prs:
      - { repo: sameera/nexus, pr: 1347, result: unchanged }
  - story: "#1296"
    result: unchanged
    prs:
      - { repo: sameera/nexus, pr: 1347, result: unchanged }
  - story: "#1297"
    result: unchanged
    prs:
      - { repo: sameera/nexus, pr: 1347, result: unchanged }
---

# Close Record: A regression eval suite over the behaviours #746 preserves in /nxs.epic

## Key Decisions

- **D1 — A task can name fixture files that the trial copies into its scratch repository (#1344).** A task can name fixture files kept beside its definition. The trial copies them unchanged into the scratch repository before the seed commit. Inline seeding stays as it is. **Why:** Inline seeding already puts files in place before the stage starts, so 1293:AC1 to AC3 are close to true today. The gap is what inline text cannot hold well. A finished discovery is many long markdown files, a drafted epic is a whole run folder, and an asset may be binary. A missing fixture file must fail before any model call. **Refuted alternative:** Keep every seed as inline text in the task definition. It needs no harness change. It lost because a multi-file discovery or draft becomes a string no reviewer reads, and a binary asset does not fit.
- **D2 — Expected issues are stated by kind, order, count rule, parent kind and labels, never by title (#1344).** A task states its expected issues by kind, order, count rule, parent kind and labels, and never by title. Kinds are read from classification labels, so every regression task declares label classification, as the reference task does. The shared canned answers give each canned issue number its own node identity, so a parent link can be traced to its child and parent numbers. **Why:** The model writes the titles and the story count fresh each run. A plain approval may also file one deferral stub for an asked-for story it left out. A count rule, such as "one or more stories, at most one deferral stub", absorbs that variation and still names the first difference. With today's one shared node identity, 1294:AC2's parent check cannot be graded at all. **Refuted alternative:** Pin the exact titles and count from one recorded run. It is the simplest to write. It lost because it fails whenever the model words a story differently.
- **D3 — The approval check counts every issue write, measured from the task's own approval stop (#1344).** The no-write-before-approval grader counts every issue write, not only creates. Its reference point is the last answer of the stop the task names as its approval stop, not the first answered gate. **Why:** The reference task's check uses the first answered gate. In the resume task that is the resume question, so a create placed between the resume question and approval would pass. Promotion creates nothing: it edits the stub. A create-only check cannot see a stub edited before approval, which is the failure that task exists to catch. Issue create, edit, comment and close are single gh verbs, so classifying them cannot misfire. Mutations made through the GitHub API stay unclassified. **Refuted alternative:** Count every write, including API mutations and label creation. It is the most complete. It lost because it must tell a GraphQL query from a mutation, and a GET from a POST, by their arguments, and one misclassified read would fail a correct stage.
- **D4 — The clean-body grader runs the checkout's own clean-body assertion (#1344).** The clean-body grader runs the checkout's own clean-body assertion over every body sent with an issue create, edit or comment, as the call record captured it at call time. It runs without the asset-path option, as the stage's own pre-filing assertion does, so local asset paths before attach are allowed. **Why:** Using the checkout's checker means a change to the razor's rules moves the grader with it, so there is no second copy of the rules. Limiting it to issue writes keeps asset uploads and API field arguments out. **Refuted alternative:** A grader-owned list of forbidden tokens. It is faster and needs no subprocess. It lost because it drifts from the razor the stage is actually held to.
- **D5 — The run-folder grader uses the toolkit's own listing and reads only the draft and source text (#1344).** The run-folder grader finds planning folders through the toolkit's own listing. Each task states removed, kept, or not judged. Reads inside a run folder go no further than the draft and its source text. **Why:** #1310 moves filing into a command and forbids changing any grader. #1286 splits the stage's instructions. A hard-coded path or file inventory could break for the wrong reason. The draft and the source text are what the razor defines, and no epic under #746 plans to change them. **Refuted alternative:** Assert the run folder's exact path and file list. It is the simplest. It lost because it pins the layout that #1284 and #1310 are free to change.
- **D6 — The reference task joins the suite unchanged (#1344).** The suite is a named list of tasks under the existing eval target. The reference task joins it with its input, script and checks untouched, and is not judged by the shared graders. **Why:** 1295:AC1 requires the reference task's expectations to stay unchanged. Its existing check already holds no create before approval, because its first answered stop is the approval. Membership by name is all #1292 needs to run the suite. **Refuted alternative:** Move the reference task onto the shared graders, so that all ten tasks are judged alike. It lost because it changes the task's expectations, which 1295:AC1 forbids.
- **D7 — The closure refusal task starts from a seeded draft and resumes it (#1344).** The closure refusal task starts from a seeded draft in which one offered story waits on another offered story, and invokes the stage with `--resume`. Today's stage then resumes at the approval digest without asking. **Why:** The script must name the number to flip before the run starts. The checker numbers the offer list from the draft. A model-written draft changes which story holds which number, and whether a chain of offered stories exists at all. A seeded draft gives the same numbers on every trial, which matters once #1292 runs three trials per task. **Refuted alternative:** An intent that dictates exactly three stories, each blocking the next, with the first as the smallest usable version. It keeps the task free of seed files, as the story's notes intend. It lost because one extra story or a different smallest version moves the numbers, and the task would fail at random.
- **D8 — A gate-script entry can answer with typed text (#1344).** A gate-script entry can answer with typed text. The question is matched by pattern, as questions without fixed labels already are. The text is returned as the answer, and the gate record holds it. If the first closure refusal trial shows the stage asking for the numbers as plain text, the script answers the approval question with one typed answer that holds the choice and the numbers. **Why:** "Approve with changes" collects the numbers apart from the choice, and today the script has no way to type "3". It also lets #1285 make its change with only a script edit: #1285 replaces the two answers with one typed input such as "approve 2,4", and it commits to changing no grader. The fallback for a plain-text request was chosen by the lead at this record's clarification gate, because the stage accepts a typed answer that clearly means approve and so stays unchanged. **Refuted alternative:** Answer the approval question with an "Other" option chosen by position. It needs no harness change. It lost because that option is not in the offered list the gate record reads, so it cannot carry the numbers.
- **D9 — Asset disclosure is graded on what the stage showed before the approval question (#1344).** The assets task grades disclosure on what the stage showed in the transcript, up to and including the approval question. It must name the declared file by its name and state who can see it. The visibility statement is matched by a loose pattern built from the asset skill's own phrase, "visible to everyone who can read that issue". **Why:** The digest is markdown in the transcript, not text in the gate record. Because D3 already holds, a disclosure shown before the approval question was shown before any write. **Refuted alternative:** Check the file name only. It never fails because of wording. It lost because "who can see it" is the behaviour #746 preserves, and a model grader belongs to #1292.
- **D10 — The suite covers the seven behaviours #746 preserves, except resuming a partly filed run (#1344).** The suite covers the seven behaviours #746 lists under "Preserve these behaviors", minus resuming a partly filed run. **Why:** Initiative #746 settles this. Its acceptance criterion says existing approval, provenance, closure, asset, promotion, resume and idempotency behaviour remains covered by tests, because the rewrite must not remove a gate that matters. The epic departs from #746 on one point, and the epic wins: resuming a partly filed run is not covered. Today the stage offers to resume only a draft that records no epic issue, and the task for a partly filed run belongs to #1310. **Refuted alternative:** none
- **A seed file the definition does not hold, or one aimed outside the scratch repository, returns a failed result with a written result record, before the stage runs.** (a decision stub the verdict on sameera/nexus#1347 confirmed). **Why:** The acceptance criterion asks for the trial's result to name the file. **Refuted alternative:** Throw before making the trial folder, as the missing-credential refusal does.
- **Graders call the checkout's `nexus` command for the unplanned and classification labels, the planning-folder listing and the clean-body check.** (a decision stub the verdict on sameera/nexus#1347 confirmed). **Why:** It is the checkout's own behaviour and adds no package dependency to the harness. **Refuted alternative:** Import the functions from the delivery-config, epic-resolve and scope-razor libraries.
- **`TrialTask.graders` is a list of record assertions that the runner applies, so their reasons fail the trial and reach the result record.** (a decision stub the verdict on sameera/nexus#1347 confirmed). **Why:** A task names only the graders that apply to it. **Refuted alternative:** One declarative expectation object that the runner interprets, or grading in each eval file after the trial.
- **A `gh-call` entry also records the status and output it was answered with.** (a decision stub the verdict on sameera/nexus#1347 confirmed). **Why:** A grader reads an issue's number and node identity from what the stage was actually told. **Refuted alternative:** Derive numbers from the order of creates and the task's canned list.
- **The promotion task's stub and the `--from` task's planned epic are both built from sameera/nexus #1199, and the discovery fixture is written from the same epic's decisions.** (a decision stub the verdict on sameera/nexus#1347 confirmed). **Why:** #1199 is an S epic with two stories, far from the sizing boundary; the discovery candidate #1111 was assessed L. **Refuted alternative:** #1242 for promotion (five candidate stories, may roll up past M) and #1111 for discovery.
- **`suite.ts` lists a maker per task, and `regression.eval.ts` runs every task but the reference task, which `first-task.eval.ts` already runs with its own checks.** (a decision stub the verdict on sameera/nexus#1347 confirmed). **Why:** The reference task stays unchanged and is not paid for twice. **Refuted alternative:** Carry each task's extra checks in the suite entry and move the reference trial into the suite's eval file.
- **The seeded discovery settles only the story-session instruction block and says it ships as one story.** (a decision stub the verdict on sameera/nexus#1347 confirmed). **Why:** With two decisions the drafter split the goal, deferred the extras, lost the deferral stub's number and left the decisions comment unposted. **Refuted alternative:** Keep the two-decision discovery and loosen the expected issues.
- **`filingGithub` also answers the backlog listing, a created issue's number, the epic's children and a comment count.** (a decision stub the verdict on sameera/nexus#1347 confirmed). **Why:** Real trials made these verification reads, and an unanswered read fails the trial although nothing was filed wrongly. **Refuted alternative:** Make the fake `gh` remember what was created, which rebuilds part of the harness.
- **The approval question gets the typed answer "approve with changes 3", followed by a second stop that answers revise and also answers the feature question again.** (a decision stub the verdict on sameera/nexus#1347 confirmed). **Why:** A trial that picked the "approve with changes" option alone showed the stage asking for no numbers, as a question or as text, and filing the ticked set. **Refuted alternative:** A second scripted stop that types the numbers, which never fires.
- **"Make Acme Notes much better for teams." is the underspecified intent.** (a decision stub the verdict on sameera/nexus#1347 confirmed). **Why:** It names no feature, user action or measure, so no functional goal can be stated from it. **Refuted alternative:** A vague but product-shaped intent such as adding collaboration, which the model may size instead of referring.
- **The closure refusal task's second stop matches any question offering revise, and marks the feature question optional.** (a decision stub the verdict on sameera/nexus#1347 confirmed). **Why:** Two real trials worded the return differently: one asked the approval and the feature question, the other asked only how to resolve the refused set. **Refuted alternative:** A fixed second stop, which passes or fails by the model's wording that run.
- **The assets task seeds the finished discovery and the diagram, and invokes `--discovery` with `--assets`.** (a decision stub the verdict on sameera/nexus#1347 confirmed). **Why:** Two real trials of a small intent, and the other small intent-mode trials, put the approval question with no digest, so no statement of who can see the file was shown. **Refuted alternative:** Retry the small intent until a trial prints the digest, or loosen the disclosure grader to the file name.
- **The oversized task names no run-folder grader.** (a decision stub the verdict on sameera/nexus#1347 confirmed). **Why:** A canned answer cannot read back the initiative body the run wrote, so a real trial kept the folder to verify it. **Refuted alternative:** Make the fake `gh` remember written bodies, which rebuilds part of the harness.
- **The gate no longer reports a never-fired stop whose questions are all optional; the oversized task's feature stop is one.** (a decision stub the verdict on sameera/nexus#1347 confirmed). **Why:** A real trial took the inferred feature without asking, and the right-size choice is that task's consent. **Refuted alternative:** Require the feature question, which passes or fails by the model's behaviour that run.

## Deviation Rationale

- **Departs from record #1344 How it works — sameera/nexus#1347 DV14.** The gate script gains a second new ability the record does not name: a question can be marked optional, and a stop of only optional questions may never fire without failing the trial. The record allows one gate-script addition, typed answers (D8), and its concept-store changes do not cover this relaxation of the eval-gate-script page's invariant 3. **Why:** the record assumed the stage asks the same questions on every run, but real trials of the unchanged stage left the feature question out or folded it into another question, so a fixed script would pass or fail by chance; the epic says a task grades outcomes and does not pin the stage's steps, and only the feature question, which is not one of the seven behaviours #746 preserves, is marked optional. **Accepted by:** @sameera (https://github.com/sameera/nexus/pull/1347#issuecomment-8049163592)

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
- G16 — named test passed at the head
- G17 — named test passed at the head
- G18 — named test passed at the head
- G19 — named test passed at the head
- G20 — named test passed at the head
- G21 — named test passed at the head
- G22 — named test passed at the head
- G25 — named test passed at the head
- G23 — named test passed at the head
- G24 — named test passed at the head
- G26 — named test passed at the head
- G27 — named test passed at the head

## Waived Stories

none

## Deferred Scope

none
