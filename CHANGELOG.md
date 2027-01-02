# Releases

Every release is one package carrying both toolkits, the component payload and this entry. What
an item says is what a lead running a pipeline stage will experience differently — not what a
commit was called, not which file moved, not which library moved. A release that changes no stage
behaviour says so.

## 2.5.0

- No change to how any pipeline stage behaves.
- **A new command, `nexus stage-steps <stage> <entry-mode>`.** It prints the step files a stage run
  reads, as absolute paths in step order. No shipped stage has step files yet, so no stage calls it.
- **Feature flags for step files.** A `feature-flags` section in your repository settings turns a
  stage's own flag on or off, one `<stage>/<flag>: on` line each. A flag adds, drops or swaps a step.
  A flag you do not name is off. No shipped stage declares a flag yet.
- **The command prints a whole list or none.** It refuses an unknown stage or entry mode and names the
  accepted ones. It also refuses a missing step file, a settings file it cannot read and a flag entry it
  cannot apply. The cause goes to the error stream on one line.

## 2.4.0

- **A full disk no longer rejects a story.** `nexus implement` stops and names the disk as an
  environment problem. It does not retry, and it does not call this a real failure. The story's commit
  stays on the local run branch, unpushed, and a re-run checks it again.
- **The test command needs 256 MiB free to run.** With less on the disk of its temporary folder,
  `nexus implement` and `nexus test-run` stop before running it. A failed run that leaves less posts
  no result on the pull request, so `analyze` has no result to read for that head.
- **Each run of the test command gets its own temporary folder**, removed when the run ends. It is
  made under your worktree base, or the system temporary folder when you declare none, and `TMPDIR`,
  `TMP` and `TEMP` point at it.

## 2.3.0

Each item below applies where features are recorded as issues. A docs-tree repository behaves as
before.

- **The filing commands refuse an epic that names no feature.** `create-epic`, `create-story` and
  `epic-file` write nothing to GitHub for it. An epic names a feature issue of the repository that
  holds the epics, in its own text too. A reference to another repository counts as none. One bad
  item refuses a whole batch, including a batch half filed before this release.
- **`close` stops before it files deferred scope for an epic with no feature.** It creates nothing
  and prints the text to add to the epic. Run it again afterwards.
- **`epic` asks for a feature** when a promoted unplanned epic or a discovery names none.
- **`decision-review` files new epics through the filing commands**, each under an existing feature.
- **A filing run that filed its epic without a feature still completes.** It files no unplanned epic
  for the left-out stories, and names them.

## 2.2.0

Each item below applies where features are recorded as issues. A docs-tree repository files intake
follow-ups as before.

- **`intake` settles a feature for each follow-up.** The gate shows one numbered line per kept
  follow-up, saying whether it will be filed and under which feature. Each starts under the landed
  change's feature. Type the changes in one answer, and the gate is shown again before anything is
  filed. `epic` does not ask for the feature again when you plan a filed follow-up.
- **`intake` does not file a follow-up with no feature.** The final report names it.
- **`intake` can file a new feature.** Name it for a follow-up, and intake checks it before approval,
  then files its issue before the follow-ups.
- **`intake` files into the repository that holds the epics.** A workspace with two repositories gets
  its follow-ups there, not in the story repository.
- **A stopped `intake` can be finished.** Approved content is saved under `.nexus/tmp/`. Run `intake`
  on the same pull request in the same checkout, and what was filed is not filed again. A pull
  request body or range that changed since is drafted and approved again.

## 2.1.0

- **`epic` writes only the stories an intent needs.** It was told to write three to eight, so a small
  intent got a padded draft. It now writes the smallest set of stories that can each be delivered
  alone, with no smallest number of stories.
- **`epic` warns when a set holds more than eight stories.** The warning names the count at the
  right-size question and at the approval question. The count alone asks no question, and no story is
  merged or removed because of it.
- **`epic` sizes once, from an outline, before it drafts.** It first writes each story's title, size and
  blockers, and rolls that outline up once. The right-size question is asked at most once, shows the
  outline, and is never asked again after a draft exists. A promoted stub is now sized this way too, so
  it can meet the question before drafting.
- **`epic` reports a draft that outgrew its outline.** The approval digest states the higher size and what
  raised it. A risk banner now follows the size of the stories that are filed.
- **`epic` and its gate agree on open questions.** The epic gate reported an unresolved clarification as
  a high finding, and `epic` then ignored that severity. The gate now reports it as decision-required,
  outside the four severities, and `epic` acts on the report as given. You answer or proceed once. If
  you run the gate by itself, read the decision-required count as well as the severities.
- **`epic` takes an approval with changes in one answer.** The approval digest offered approve, approve
  with changes and revise, and asked for the numbers apart from the choice. It now offers approve and
  revise. Type `approve 2,4` to flip lines 2 and 4 and file. The old form `approve with changes 2, 4`
  is refused, and so is `approve 2 and 4`: type the answer again.
- **`epic`'s instructions are longer.** They grow from 1,191 to 1,254 lines and from 106,363 to 112,155 bytes
  with these changes. They were 1,320 lines and 132,793 bytes at the baseline, and 1,182 lines and
  105,123 bytes after #1310.

## 2.0.2

- **`nexus feature-issue migrate --apply` writes to an epic or stub whose body has CRLF line endings.**
  It edited no such issue and reported it as failed, saying its body did not read back as written. A lead
  who saw that runs it again with `--apply`; no check by hand is needed. A body whose text changed since it
  was listed is still left alone.

## 2.0.1

- **`nexus feature-issue migrate` finds the features of a workspace hub.** In a hub it looked only in
  `docs/features`, so it found no features and gave no epic a feature issue. It now reads the hub's docs
  root, which is the repository root unless `hub.docs-root` says otherwise, and records each feature as
  `features/<slug>`, the same path the `epic` stage records there. A lead who ran it in a hub runs it again. A single
  repository behaves as before.
- **`migrate` refuses when the docs root cannot be resolved,** for example a `workspace.yml` that does not
  parse or a member whose hub is not checked out. It names the reason, reads and writes nothing, and
  exits 1.
- **`migrate` counts a README link only when it points into the epic repository.** A link to the same
  number in another repository used to place the unrelated epic under that feature. Relative links still
  count. If the epic repository cannot be resolved, the run stops and writes nothing.

## 2.0.0

- **Breaking: `epic` and `decision-record` publish `--assets` files into your team's asset store again,
  not as GitHub issue artifacts.** GitHub removes the scripts from an HTML artifact, so an interactive
  mockup did not work. What a lead must do: declare `asset-store` under `github:` in `settings.yml`, or
  in the hub's `workspace.yml`, naming a repository every member can write to. Until then both stages say
  once that assets are unsupported and file the issues without the files. There is no fallback to
  artifacts.
- **An HTML mockup opens through a renderer you host, with its scripts running.** Host the renderer from
  the "Set up the Nexus asset renderer" manual page, then declare its address as `asset-renderer`. Without it an
  HTML file is a plain link to its source, and the approval digest says so. `asset-size-cap` limits one
  file, 5 MB by default. With a renderer configured, an HTML file whose name holds `#`, `?` or `%` stops
  the run before drafting, because its link could not work.
- **`epic` publishes every asset before it creates the first issue.** Each body is filed with its final
  reference, pinned to a commit. When a publish fails, no issue is created. Repeat the filing, or
  answer `finish`: it publishes only what is missing or what you edited. A picture shows inline again, also
  in an `<img>` tag, and any file type can be carried.
- **`epic` finishes a run that an earlier release left half filed.** Where an already filed body still
  holds a local path, the filing publishes the file and puts the reference in. A body that already links
  to an artifact is left as it is.
- **The approval digest of `epic` and `decision-record` names the store and whether it is public.** It
  warns when the store is public and the issues are private.
- **Breaking: `/nxs.hld` publishes its page into the asset store.** Without a declared store it shows the
  page and does not offer to publish it. `nexus implement` reads pages from the store, and still reads a
  page that releases 1.29 to 1.63 posted as an artifact.
- **Breaking: `nexus assets attach` and `nexus assets add` are removed, and `nexus assets check` prints
  the store.** The filing stages use `nexus assets resolve`, `publish`, `visibility`, `check` and
  `rewrite`. Change any script of yours that calls the removed two. Issues that already link to an
  artifact keep working; no stage rewrites them.

## 1.63.0

- **`/nxs.code-review`, run ahead of `analyze`, links the review thread that already raised a
  finding.** After the review, it reads the threads on the pull request and on each open one it
  contains. When a thread by an owner, member or collaborator is about the same defect, the finding
  shows "Already raised:" with the link and whether somebody replied. When a reply names a pull
  request or a fixing commit, you also see whether each named pull request is open, merged or closed,
  or whether the commit is in this head. The author sees the same link at the start of the comment.
- **A link changes no rating, group, verdict or placement.** A comment from an outside account gets a
  link only, and only when no other thread matches.
- **The ranking names the pull requests whose threads it read.** When a read fails, the ranking and the
  verdict question say so. A pull request of the stack with newer commits than this one is not read.

## 1.62.0

- **`/nxs.code-review`, run ahead of `analyze`, tells you which findings are already in another open
  pull request.** When a pull request contains another open one, its diff also shows that one's lines.
  Findings on those lines now go into a fifth group, "Fix in #N", with the real number of the nearest
  contained pull request. They no longer make the skill recommend request changes on the pull request
  under review.
- **The verdict question says what a merge brings along.** It names the contained pull request, says
  that merging this one merges those lines, and gives the count and highest severity of the findings
  in "Fix in #N". You can still choose request changes. The posted review tells the author the same.
- **The new `nexus review-origin` finds the lines.** It reads GitHub and posts nothing. A finding counts
  as the pull request's own when the pull request did not add its line, or when GitHub left out the
  diff that would tell. When the command fails, or a push moved the head during the run, the review
  goes on with four groups and tells you that the contained pull requests were not checked.
- **`nexus review-rank` accepts an optional `inherited` value per finding.** Without it, every finding
  gets the same group, number and recommended verdict as before.

## 1.61.0

- **`/nxs.code-review`, run ahead of `analyze`, no longer posts a finding on a changed line without an
  inline comment.** When a finding on a changed line is marked body-only, `nexus review-post` stops with
  `body-only-on-changed-line`, lists every such finding and posts nothing. Before, the review was
  posted without that comment and without a warning. A review that also has wrong inline comments
  shows both lists in the same run. A file whose diff GitHub left out is not checked.
- **The skill marks findings body-only from the same diff that `nexus review-post` checks.** Before, the
  two could disagree on a line between two changes, and a very large pull request could not be read. A
  finding in a file whose diff GitHub left out is now body-only, so it no longer blocks the review.
- **`/nxs.code-review` now works with a pull request given as `owner/repo#N`.** Before, the step that
  finds the head commit failed on that form.

## 1.60.0

- **`/nxs.epic` files an approved draft with `nexus epic-file`.** The stage first makes a call that
  checks everything and writes nothing to GitHub, then one call that files. The completion report
  repeats what the command says it filed. An incomplete filing is reported as incomplete, with each
  step that remains, and the stage creates no issue by hand.
- **The numbers you type at approval go to the command as typed.** `/nxs.epic` no longer edits the
  draft to apply them. A selection the command refuses brings back the same checklist with the
  reason. After a selection was applied, the stage offers only `approve` and `revise`.
- **`/nxs.epic` now files nothing where epics and stories go to different repositories**, until #1394
  is fixed. The stage names both repositories after the approval and keeps the run folder.
- **`/nxs.epic` now offers to finish a run that filed part of its epic and then stopped.** At the
  start of a new session it names the run, its epic issue and the steps that remain, and asks whether
  to `finish` it or start `new`. `finish` asks for no second approval and files only what is missing.
  `new` leaves the old run as it was and gives the new run its own folder. An unfiled draft is left
  as it was too, even when the new run would have had the same folder name. You see the question on
  every start until the run is finished or its folder is deleted.
- The `/nxs.epic` instructions went from 1,293 to 1,182 lines and from 119,235 to 105,257 bytes.

## 1.59.1

- No change to how any pipeline stage behaves.
- **`nexus epic-file` posts the decisions comment with `gh issue comment`**, the call `/nxs.epic` uses.
  The comment, its marker and where it goes are the same, and it is still posted once. Its text now goes
  through a file, so a long set of decisions no longer has to fit on a command line.
- **For maintainers of Nexus itself, the eval harness's stand-in for GitHub answers more reads:** an
  issue's type, output printed as JSON, and the plain comments view of an issue. The harness is not part
  of the installed package.

## 1.59.0

- No change to how any pipeline stage behaves.
- **`nexus epic-file` now applies the reviewer's selection.** `--select` takes the numbers typed at the
  `nexus razor-offer` checklist. The ticked set with those lines flipped is written into the draft once,
  reading-list pages included. A selection that cannot be taken writes nothing and names the numbers and
  the reason. With no selection the ticked set is applied, so unticked stories leave the draft.
- **A changed story set is held to its complexity.** When the filed set differs from the drafted one and
  the recorded `complexity` does not fit it, nothing is filed and the result names it for re-deriving.
- **`--stop-before-filing` applies and checks everything, then writes nothing to GitHub.** The result
  names the filed set, the stories left out, the values still missing and the steps that remain.
- **More faults stop the command before it writes to GitHub.** It refuses an epic title that holds `---`,
  a `statement` that is not one line of clean prose, an asset path that reads as a story reference, and a
  story that holds a heading above level 4. A line like a heading inside a code block no longer cuts a
  story short. It also refuses a story with a checkbox line that got no `AC<k>` ID or with no criterion
  under a heading that reads exactly `Acceptance Criteria`, a ticked story whose title the smallest usable
  version line cannot name (one that holds `;` or `**`), and a deferral stub or feature statement that
  names a declared asset.
- **An incomplete result names every step that remains**, also when the feature issue is what failed, when
  a partly filed run is refused, and until the blockers between the stories were recorded.
- **An asset counts as attached only when the issue no longer holds its local path.** Attaching replaces
  only a link to the path alone, so a draft with a link such as `[flow](flow.md#login)` is refused before
  the first write to GitHub, and the result names the body, the line and the link.
- **A story deleted from the draft after a selection was applied counts as left out.** An asked-for one is
  listed on the deferral stub, and the complexity is checked against the smaller set. A story that was
  only given another title is not left out. When a story's title and text changed together, the result
  warns and names both titles, so run it with `--stop-before-filing` after such an edit.
- **A missing `feature_path` is named as a value to supply** where features are recorded in the docs tree.
  A new feature whose path is added or corrected before anything is filed gets its row in the features
  index.
- **A feature name that holds `---` is refused** when a feature issue would be filed under it.
- **A repeat that cannot tell the repository still says what is filed.** With an expired GitHub login, the
  result names the issues earlier calls filed and every step that remains, and writes nothing. A step
  that only GitHub could confirm is worded as a check. For a run `/nxs.epic` left half filed, it names
  the epic and the stories on record, and one step to finish the filing. It does the same when such a run
  is refused for a fault of the whole draft, such as an ordering block with no row for a story.
- **Dropping a criterion or a boundary removes the whole item**, with its wrapped lines and paragraphs.
- **A deferral stub carries no issue type when no epic type is declared**, where it got the story type.

## 1.58.0

- No change to how any pipeline stage behaves.
- **`nexus epic-file` now files the deferral stub.** After every story exists, it files the asked-for
  stories that were left out as one unplanned epic that names the originating epic and lists their
  titles. A promoted stub whose own deferral counted one story defers nothing further, and the result
  names what was dropped.
- **The caller supplies one new value** in `epic-file.inputs.json`: `stub`, with `line` (what is still
  unbuilt) and `estimate` (`S` or `M`). A run that owes a stub and lacks either writes nothing.
- **`--select` and `--stop-before-filing` are still not handled.**

## 1.57.0

- No change to how any pipeline stage behaves.
- **`nexus epic-file` now does the work around the issues.** It files and closes the feature issue
  before the epic when one is owed, and checks that the feature issue lists the epic. It attaches the
  assets in `assets.json`, posts the decisions comment once, and, where features live in the docs tree,
  links the epic from the feature's README and adds the index row for a new feature.
- **The caller supplies two new values** in `epic-file.inputs.json`: `statement`, the feature's one
  line, and `decisions`, the text of the decisions comment. A run that needs `statement` and lacks it
  writes nothing.
- **A filing is complete only when this work is done.** The result names each asset and each step that
  remains, and the run folder is kept. The deferral stub and `--select` are still not handled.

## 1.56.0

- No change to how any pipeline stage behaves.
- **`nexus epic-file` now finishes a filing that stopped partway.** Run it again with `--draft` on the
  same run folder. It creates only what is missing, also from a new session, and files the text that was
  approved even if the draft was edited since. It also continues a run that `/nxs.epic` left half filed.
  When it cannot tell that a story was not filed before, it creates none and names them.
- **The command reads GitHub back before it reports complete.** It links stories to their epic and sets
  a missing kind label, issue type or design label. What it cannot set or confirm leaves the filing
  incomplete.
- **`nexus create-story` records a new issue's number before it does anything else with it**, so a run
  stopped right after a create does not create that issue again.

## 1.55.0

- No change to how any pipeline stage behaves.
- **A new command, `nexus epic-file`, files an approved epic draft.** `/nxs.epic` does not call it yet.
  `--draft <epic.md>` creates the
  epic issue and one issue per ticked story, in the order of the draft's ordering block, and prints one
  JSON result. `--promote <issue>` fills in a stub's issue as the epic. It does not yet attach assets,
  write feature navigation, file a deferral stub, apply a selection or finish a run that stopped. A
  result with such a step left is reported incomplete and keeps the run folder.

## 1.54.3

- No change to how any pipeline stage behaves.
- **The instructions of `/nxs.epic` no longer repeat the scope rules the razor owns.** Each step where
  those rules apply now says what to do and which command to run, and names the razor for the rule. The
  gates, the choices, the commands and the filed issues are the same.
- **The instructions of `/nxs.epic` no longer repeat how an asset reaches an issue.** The asset contract
  states that, and the stage says when to act and what to do with each result. Passing `--assets` works
  as before.
- **The instructions of `/nxs.epic` state its two planning rules once.** Planning commits nothing, and
  nothing is written to GitHub before you choose at a gate. The phases refer to that one statement.
  Every gate still stops in the same place with the same choices.
- **The instructions of `/nxs.epic` no longer carry the history of the stage.** Notes on earlier shapes
  of the stage and of the epic document moved to a design document for maintainers. A draft from an
  older version still resumes with its recorded feature as the default.
- **The instructions of `/nxs.epic` no longer repeat what a command's own usage says.** They give the
  call and what the stage does with each result. `nexus --help` now lists every flag of
  `nexus create-epic`, `nexus create-story` and `nexus config write-github`, and no longer lists two
  that were refused. A maintainer's test run fails when an instruction gives a command a flag its usage
  does not declare.
- **The instructions of `/nxs.epic` are about 10% smaller.** They went from 1,320 to 1,293 lines and from
  132,793 to 119,235 bytes, so each run of the stage reads less.

## 1.54.2

- No change to how any pipeline stage behaves.
- **Maintainers of Nexus itself can run a whole eval suite with `pnpm eval:suite`.** The eval
  harness is not part of the installed package, so nothing an adopter runs is different. A suite
  run also has a model grade the quality of the stories each trial filed, beside its verdict.
  `pnpm eval:suite target` now runs four tasks that check planning and approval behaviour due to
  change.
  Two complete runs can be joined into one committed baseline, and a later run compared with it.

## 1.54.1

- **`/nxs.epic` no longer reports a finished filing as incomplete because of a word that starts with
  "story-".** Filing the stories read an epic slug or a file name such as `story-map` as a reference
  to a story it could not find, printed "INCOMPLETE — action required", and kept the run folder,
  although every issue was filed. Now only a reference written as `STORY-…`, or with a story number
  after the prefix, is reported when it names no story in the batch.

## 1.54.0

- **A departure in the `/nxs.analyze` verdict now shows the rule it breaks, so you can decide without
  opening another page.** Its first line says BREAKS for an invariant or a guarantee and DEPARTS FROM
  for anything else, and links a concept page's invariant to the page as it was checked. Below it come
  the rule in its own words, what the code does, and the location. When an acceptance criterion asks
  for the change, the verdict quotes that criterion in full and replaces the fix with the decision to
  make: accept the departure and update the rule, or keep the rule and change the criterion and the
  code. Nexus copies every quote from the concept page, the decision record or the story, and
  publishes nothing when a departure names an invariant or a criterion that does not exist. A verdict
  published before this release still reads the same way, and its items show no quotes.
- **A `nexus implement` fix round is told which criterion asked for a departure**, with the rule and
  the criterion quoted, so it can see that undoing the change would break the story.

## 1.53.1

- **`nexus assets add` and `nexus assets attach` work again for HTML, Markdown, text and `.url`
  files.** Every such file was refused by `gh` with "specify the name with `#<name>` or `--name`, not
  both", because Nexus gave the artifact's name twice. It now gives it once, and the artifact is
  still named after the file. This also restores asset attachment in `/nxs.epic` and
  `/nxs.decision-record`, and publishing in `/nxs.hld`. Images and videos were not affected.

## 1.53.0

- **`/nxs.analyze --pr <N> --resolve` on an unchanged head is no longer refused for a missing
  weakening review.** An answer run on a head that has not moved never runs the review. When the
  earlier verdict has no weakening lists, the new verdict writes empty lists and records the review
  as skipped. The next answer run whose head moves runs the review over the pull request's own
  changes, even when only a trunk merge moved it.

## 1.52.0

- **Go tests count for the guarantees they name.** `nexus implement` now tells a story session, the
  last story's sweep and every fix round to carry a guarantee tag in a subtest name (in Go, a
  `t.Run` name) and never only in a comment, in a language whose test function names cannot hold a
  colon. A Go subtest named that way is counted for its guarantee in the `nexus test-run` result
  when the declared command writes a report that lists subtests. `/nxs.analyze` now finds a tag that
  sits only on a comment line in a test file and names it on its guarantee's row in the verdict, by
  file and line and, for Go, by test function, with the reason that a tag in a comment is not
  counted. It does this with or without a test-run report and raises no finding for it. A test in
  any other language counts as before.

## 1.51.0

- **`/nxs.analyze` and `/nxs.close` stop grading a guarantee by its named test.** The verdict now
  shows each guarantee's named tests as a fact: a named test passed at the analyzed head, one
  failed there, or no result is shown. The tested and judged grades are gone, and a passing named
  test or no result never changes whether a guarantee holds, which analyze still judges from the
  code. A failing named test is still one critical departure that cites the test. A criterion's
  row lists every guarantee that cites it and carries no mark from a test result. With no test-run
  result for the head, the verdict says no named test result is shown and names `nexus test-run`.
  The test-fit reviewer is retired, so the draft needs no `testFit` and the ID step no longer
  refuses one that is missing. The close record and the close comment list each guarantee's newest
  result under named-test results, in the same form, and read a verdict from an earlier release by
  showing tested as passed, failing as failed and judged as no result. The `nexus test-run`
  no-report text and help line no longer say a guarantee is marked judged. A verdict written by
  this release stays readable by an earlier release, but that release's close shows every
  guarantee as judged, so run close with a release at least as new as the one that analyzed.

## 1.50.0

- **`nexus implement` stops asking for a named test for a guarantee about UI, I/O or timing
  behaviour.** A decision record can now mark such a guarantee inside its own sentence, with `No
  named test: UI.`, `No named test: I/O.` or `No named test: timing.`, placed directly before its
  serves statement. `/nxs.decision-record` drafts the mark, shows it at the checkpoint before you
  approve, and refuses any other value or position through the new `nexus record-no-test`
  check, which also runs on the final text. The implement command reads the marks and leaves a
  marked guarantee out of the named-test instruction in every story session, the last story's
  sweep and every fix round, and tells the session to add no slow, end-to-end or timing-dependent
  test only to cover it. Every other guarantee still gets a named test. Analyze raises no finding
  for a guarantee with no named test, marked or not. A record filed before this release has no
  marks, so all its guarantees still get named tests; revise the record to mark one.

## 1.49.0

- **`/nxs.analyze` ranks a weakened test high, so `nexus implement` fixes it before the pull
  request is ready.** The test check now has a weakening review. It looks at every existing test
  in a changed test file, tagged or not, and at every changed file for a change that weakens how the
  suite runs, such as a clock pinned for every test. It reads the decision record too, so a test
  change a decision calls for is not reported. Each weakened or deleted test, and each suite
  weakening it reports, is a high finding that Nexus ranks itself, so the implement command puts it
  on a fix round's work list and does not mark the pull request ready while it is open. An
  engineer's answer on the pull request, with a reason, stops it blocking like any other high
  finding, and the finding keeps its ID and answer when the review runs again. A tag naming a
  guarantee the record does not carry, and a named test whose tag is missing at the head, stay low;
  when a weakened test carries that missing tag in the same file, only the high finding shows. The
  review runs on every full analyze, with or without a test-run result. On an answer run with a
  moved head it runs again only when the pull request's own changed files differ since the
  earlier verdict, or that verdict predates the review; a trunk merge or rebase alone reuses the
  earlier result. The ID step now refuses a draft with no `weakening` lists when the review runs.
  Expect more fix rounds from reports that misread a deliberate test change; answer the finding on
  the pull request to clear it.

## 1.48.0

- **`/nxs.decision-record` refuses a guarantee that cites its decisions only before its serves
  statement.** A guarantee such as `A holds (D2). Serves: 1203:AC1.` used to be filed, and later
  stages then read no decisions for it. The check now names the guarantee, whatever stands between
  the two, and filing stops until it ends with the decision citation. A guarantee that cites no
  decision, or names one in plain prose such as "as D2 says", is still accepted. A record already
  approved in that form keeps its criterion marks in `/nxs.analyze`; a revision of it has to add the
  closing citation.
- **`/nxs.decision-record` and `/nxs.analyze` read each story from the repository it was filed in.**
  Both now use the story repository, or the epic repository when none is declared, on the host its
  setting names. Before, a setting with a host in front, such as one on GitHub Enterprise, made
  every story unreadable and stopped the run, and `/nxs.analyze` looked for the stories in the epic
  repository even when a separate story repository was declared. The check that runs just before a
  verdict is published reads the stories the same way, so it no longer refuses a verdict over how the
  repository setting is written. The message that stops a run on an
  unreadable story now names the repository. `/nxs.decision-record` takes these settings from the
  checkout it resolved, not from the directory the command happens to run in.
- **`/nxs.analyze` no longer lists a criterion both as marked and as a coverage gap.** A guarantee
  that cited a criterion with a leading zero, such as `1203:AC02`, gave `1203:AC2` a mark and also
  listed it as a gap. It now gets the mark only.

## 1.47.0

- **`nexus implement` runs a failing test suite again before it stops.** At each of the four points
  where it runs the suite (the base commit, an unpublished commit on a resumed run, a story's commit
  and the head before an analyze round) it now puts the checkout back to the tested commit and runs
  the suite again, at most twice more, and starts no attempt after one passes. A suite that passes
  on a retry no longer stops the run; the output names the tests that failed earlier and calls them
  flaky. After three failures the run stops with one of three endings: a real failure naming the
  tests that failed in every attempt, an unstable environment naming the failing tests of each
  attempt (two tests are the same only when name and file both match), or a real failure when an
  attempt did not say which tests failed or did not finish. A suite that cannot be run, a refused
  test run and a result that cannot be posted still stop the run with no retry. Before an analyze
  round the pull request still gets one test-run result, from the last attempt; `nexus test-run` run
  by hand still runs once. One line of the pull request's status section names every flaky test a
  retry excused, with the suite point and commit, and later rewrites of the section keep it. A
  failed story's commit is kept or set aside by the failures of all attempts together. A flaky test
  in a story's own files fails the story's check, both right after the story is built and when a
  resumed run checks an unpublished story commit; so does a flaky test that cannot be traced to a
  source file, or an earlier attempt that named no failing test. A flaky test in a file the commit
  did not change passes. A failed check stops the run as before, and the commit is set aside. A
  commit that claims no story is not held to this rule.

## 1.46.0

- **`/nxs.epic` no longer stops before drafting to ask which feature the epic belongs under.** It
  drafts first and asks for the feature only when it needs it to file. For a single epic, the
  feature question is now part of the approval digest, in the same question as approve, approve
  with changes and revise, so a scope sized M or smaller reaches its first stop with the draft
  ready. On the oversized path, the feature question comes straight after you choose to file
  stubs, before any stub is filed. The option you pick still says whether a new feature issue is
  filed or an existing one is reused. A promoted stub and a consumed discovery still ask nothing,
  because their feature is already recorded. A draft left unfiled by an older version offers its
  recorded feature as the default when you resume it.

## 1.45.0

- **New `/nxs.decision-review` reviews a decision record with the lead, one choice at a time.**
  Give it the epic's or the record's issue number. It reads the epic, its stories and the lead's
  decisions as the authority, then checks the record for drift (an item the lead turned down that
  comes back), over-specification (a mechanism no criterion asks for), guarantees no criterion
  backs, ownership calls, obligations handed to issues that do not carry them, designs around
  capabilities no user can reach, and choices the lead never weighed. It puts each open choice to
  the lead in plain prose, with a concrete case and a recommendation, one per message. It then
  drafts the issue changes and a review comment asking the author to revise, or names the
  `--revise` run when the record is the lead's own. It writes nothing until the lead approves the
  draft, and it never edits the record's body. Its start runs as one command,
  `nexus decision-review prepare <N>`: it resolves the epic and the record from either number,
  refuses an epic with no record, a story's number and a withdrawn record, says whether the review
  ends in a comment or a `--revise` run, and writes the record, the comments, the parent initiative
  and its other epics, and every issue the record cites to files the review reads. It runs only
  when you type `/nxs.decision-review`: Claude does not start it on its own, because it writes to
  GitHub.
- No change to how any pipeline stage behaves.

## 1.44.0

- **The `/nxs.decision-record` checkpoint recommends applying the changes it blocks on.** When the
  account that opened the epic is the one running the stage and at least one promised epic or story
  change can be applied, the checkpoint first asks a question of its own: apply the changes
  (recommended) or continue without applying. It shows each issue that would be edited with the exact
  old and new wording, and each change it cannot apply with the reason. Choosing apply edits the
  issues and shows the checkpoint again with those blockers cleared. Any other answer edits no issue.
  When someone else opened the epic, when either account cannot be determined, or when no change can
  be applied, the checkpoint asks only its four-exit question, as before. The Codex version carries
  the same offer from the shared text.

## 1.43.0

- **`/nxs.decision-record` can apply the epic and story changes its record promises.** A new
  command, `nexus record-apply`, edits the epic issue and the stories listed under it, and only when
  the account that opened the epic is the authenticated account. Its preview names each change it
  can apply with the exact old and new wording, and each change it cannot with the reason. It applies
  a change only when the old wording is on the issue exactly once, character for character and again
  ignoring case and spacing, and when the new wording is not already there. One edit goes to each
  issue and leaves the rest of its text byte for byte unchanged. The stage then runs the checkpoint
  again, and the live issues alone decide which blockers are cleared. A promised addition, an issue
  outside the epic and the epic's decision record are never edited. The stage still edits nothing
  unless the lead chose to apply; the checkpoint question that offers it arrives separately.

## 1.42.0

- **`/nxs.analyze` lists the criteria no guarantee cites.** On a pull request, for a decision record
  whose guarantees carry `Serves:` statements, the verdict lists on one line under "Worth a look"
  each live criterion with an ID, in a story the pull request covers, that no guarantee cites. A gap
  is information only: it has no severity or item number, changes no count, headline, review event
  or close outcome, and needs no answer. A criterion added after the record was approved shows as a
  gap until a revised record cites it. An epic with no record, or a record filed before the
  `Serves:` statements, lists none.

## 1.41.0

- **`/nxs.analyze` shows each criterion's evidence mark.** On a pull request, for a decision record
  whose guarantees cite criteria, a criterion that a guarantee cites now shows `tested`, `judged` or
  `failing` on its row of the evidence section, with the guarantees behind that mark. One failing
  guarantee makes the criterion `failing`; otherwise one judged guarantee makes it `judged`;
  otherwise it is `tested`. The mark is worked out by the toolkit on every run from the guarantee
  marks and the stories as they stand, never by the model. It changes no judgment of whether the
  criterion is met and adds no finding. A story that cannot be read stops the run. An epic with no
  record, or a record filed before the `Serves:` statements, shows no criterion mark.

## 1.40.0

- **`/nxs.decision-record` has each guarantee say which criteria it serves.** In an epic whose
  acceptance criteria carry IDs, every guarantee now ends with a `Serves:` sentence naming the
  criteria it serves by story and ID, such as `1169:AC2`, or saying `Serves: none.` before its
  decision citation. The sentence is plain text the lead reads before approving the record.
- **`/nxs.decision-record` stops filing on a wrong serves statement.** Before the record is created
  or updated, the stage reads the epic's stories from GitHub and refuses when a guarantee has no
  statement, has a malformed one, or cites a criterion that is not live. The message names each
  guarantee at fault. A criterion the record itself promises to add counts as live, and a story that
  cannot be read stops filing. An epic whose criteria carry no IDs, and a revision of a record
  approved without these statements, are filed as before.

## 1.39.2

- **`/nxs.distill` shows a landed change's title as code text.** The change line on a feature page,
  and the change comment on a feature issue, now write the title inside an inline code span, so
  nothing in it links or notifies: a web address, a commit SHA, an issue reference, a CVE or
  advisory ID, an `@` mention and `$` math all show as typed. Ordinary titles keep their characters.
  Invisible characters (tag characters, soft hyphens, variation selectors, fillers, control
  characters) are removed, a backtick becomes an apostrophe, and `[`, `]`, `<` and `>` become a
  space, so a title cannot close the span or imitate a link or a hidden marker. Lines written
  earlier with a bold-only title are still recognised, so a change is never listed twice.
- **`/nxs.intake` names a follow-up's feature issue the way `/nxs.epic` does.** The follow-up stub
  it files always carries the feature issue as a bare `#N`, even when the epic repository is not the
  checkout's own. It no longer writes `owner/repo#N`, which the stub readers rejected. The
  `feature_issue` key and the `feature issue` line it writes end at their value, with no trailing
  comment, so the filer and the stub readers parse them as written.

## 1.39.1

- **`/nxs.distill` puts a feature page's change line into the distillation PR.** The line written
  for a drained fix or intake change is now staged with that entry's pages, so the PR carries it
  instead of leaving it uncommitted in the checkout.
- **`/nxs.distill` records a fix by its bare issue number when no epic repository is declared.**
  A fix entry whose reference is a bare number now resolves against the checkout's own repository,
  so its line is written on the feature page, or its comment posted on the feature issue, instead of
  the recorder failing. When the checkout names no repository either, the change is reported as not
  recorded and the drain goes on.

## 1.39.0

- **`/nxs.intake` follow-ups name their feature.** Each follow-up intake files as an epic stub now
  names the feature settled at the approval gate, in the form a stub filed by `/nxs.epic` has: the
  feature's recorded path, and its feature issue when there is one. All follow-ups of one intake get
  the same feature, and a follow-up from an intake with no feature carries no feature line.
  Planning such a stub with `/nxs.epic` uses that feature without asking for one.

## 1.38.0

- **`/nxs.intake` settles which feature a change belongs to.** At its one approval gate, intake
  states the feature the pull request identifies as a fact with its source, which the lead can
  correct. With features as GitHub issues, a feature is identified when exactly one issue the pull
  request links is a listed feature, the rule `/nxs.fix` already uses. With features in the docs
  tree, it is identified when the pull request description or a linked issue names the feature's
  folder or exact name. When no single feature is identified, the lead can name one or leave it
  empty, and an empty answer never blocks approval. The entry records the feature as settled, and
  its feature issue when there is one, so `/nxs.distill` has a feature to record the change on.
  Intake never infers a feature from the diff.

## 1.37.0

- **`/nxs.distill` shows a landed change on its feature issue.** In a repository that records features
  as GitHub issues, a drained fix or intake entry that names an existing feature gets one comment on
  that feature issue: the change's title and a link to the reference the entry recorded, written in
  full as owner, repository and number. The comment is posted only after the distillation PR is open,
  so a declined or stopped run changes no feature issue. The issue's text and its open or closed state
  are never changed, and no feature page is created. Running distill again for the same change posts
  nothing; nothing is posted either when the issue's comments cannot all be read. When the feature
  issue cannot be found or updated, the report names the change and the feature, gives the command that
  repeats only that post, and the distillation PR is still opened. The PR description lists each change
  and the feature issue it is due on.
- `nexus landed-change` gains `post`, which does the lookup, the repeat check and the comment.

## 1.36.0

- **`/nxs.distill` lists a landed change on its feature page.** When a drained fix or intake entry
  names a feature kept in the docs tree, the distillation PR adds one line under that page's
  `## Changes`: the change's title and a link to the reference the entry recorded, written in
  full as owner, repository and number. Draining the same change again adds no second line, even
  under a new title. An entry that names no feature drains as before. An entry whose feature
  matches no page, or more than one, is named with that feature at the checkpoint, in the pull
  request description and in the report; no page is created and the drain goes on.
- New `nexus landed-change record` command does the lookup, the repeat check and the write.
  Repositories that record features as GitHub issues are not changed by this release.

## 1.35.0

- **`nexus implement` sessions run only the affected tests while they work.** Story sessions and fix
  rounds are now told to run the tests their changes affect between edits, and the full test command
  before they commit. This saves time in a repository with a slow suite. The command's own suite
  runs are unchanged: at the base commit, at each story's commit and before each analyze round.

## 1.34.0

- **`/nxs.analyze` names criteria by their ID.** In a story whose criteria carry IDs, every
  finding, unconfirmed item and check by hand names the criterion as `<story>:AC<k>`, such as
  `1171:AC2`, so it still points at the same criterion after the story is amended. A criterion
  with no ID in such a story is named `#<story> position <k>` and listed as a check by hand. A
  removed (struck-out) line is never judged. Stories with no IDs keep `AC<k>` by position.
- `nexus verdict-check` now reads each story the verdict cites and refuses to publish when an ID
  names no live criterion, when a criterion with an ID is named by its position, or when a story
  cannot be read. Nothing is applied or carried forward for an unknown ID.

## 1.33.0

- **`/nxs.decision-record` checks the criterion-ID rules in an amendment.** When a decision
  rewords, adds or removes a story's acceptance criterion, the amendment check now reports wording
  that breaks the ID rules: a reword or removal that drops the criterion's `AC<k>:` ID, an
  addition numbered at or below a number the story already used, two additions sharing a number,
  or a removal still written as a checklist item. A removed criterion stays on the story as a
  struck-out line that keeps its ID, such as `- ~~AC2: …~~ (removed)`, so its number is never
  reused. The stage still never edits a story issue; you apply the wording. A removal whose old
  wording quotes the criterion without its ID is reported when applying it would leave a checklist
  item; quote the whole line, from its checkbox and ID, as the old wording.

## 1.32.0

- **`/nxs.epic` gives every acceptance criterion a stable ID.** When the epic is filed, each
  criterion on each story issue starts with `AC1:`, `AC2:` and so on, in list order, numbered
  after your cuts at the approval digest. The digest shows no ID. Outside its story, cite a
  criterion with the story's issue number in front, such as `1169:AC2`. Filing stops before any
  issue is created when a story has a criterion without an ID or two criteria with the same ID.
- Epics filed before this release get no IDs and are rebuilt as before.

## 1.31.1

- **The update notice appears sooner and names both update steps.** Nexus now rechecks npm 12
  hours after a successful check, and 1 hour after a failed one, instead of once a day. The notice
  tells you to update the package with npm and then run `nexus install`, so the pipeline stages
  are updated too. A failed check keeps the last version it found, and a check left unfinished by
  a killed process no longer blocks later checks for a day.
- No change to how any pipeline stage behaves.

## 1.31.0

- **Nexus reports available updates on standard error.** Any command can show the installed version,
  the latest published version, and the npm command to update. Nexus checks npm in the background
  at most once a day and uses the cached result on later invocations.
- No change to how any pipeline stage behaves.

## 1.30.0

- **`nexus implement` judges only what changed after the first verdict.** Every analyze round
  after a fix round now runs `/nxs.analyze --pr <N> --resolve`, so it carries the open items of
  files the fix did not touch instead of drawing new ones from them. A re-run's first analyze does
  the same when a trusted verdict is already on the pull request; with none it is a full run, as
  before. A revised decision record still makes analyze judge the whole pull request.
- **`nexus implement` marks the pull request ready once no Critical or High item is open.** The
  loop now ends where analyze's own gate ends. Medium items no longer get a fix round and no longer
  keep the loop running: they stay on the verdict, and the finished run status names them for the
  lead to decide. A fix round works only the open Critical and High items, and a round counts as
  progress only when the set of open Critical and High items changed. A ready pull request still
  needs a passing test run for its head.
- **A `nexus implement` fix round escalates a record conflict in the round that finds it.** The
  fix agent now reads every decision and guarantee of the record that governs the code it changes,
  not only the ones an item cites. An item whose fix would force a choice between two designs, one
  it would otherwise record in a decision stub, is an escalation: it gets no code change and the
  run stops naming it. Before, such an item was fixed the way analyze suggested and came back on
  the next verdict as a departure.
- **One escalation no longer holds back a `nexus implement` fix round's other items.** The fix
  agent fixes and commits every fixable item even when another item escalates. The run checks and
  pushes those fixes, then stops and names every escalation with its reason. The pushed head has
  no verdict yet; the next run's first analyze judges it. A round with only escalations commits and
  pushes nothing, as before.
- **`nexus implement` runs the test command at the base commit before any agent starts.** If the
  suite fails on the commit the run branch starts from, the command refuses and shows the failing
  tests, instead of building a story and then rejecting it. Every run, re-runs included, pays for
  this one extra suite run. A story whose check fails only in tests that the test report files under
  files the story did not change now keeps its commit on the local run branch, unpushed, and the
  run stops for a re-check; the re-run checks that commit again before any session. Any other
  failed check is rejected as before. The file a failing test is filed under is the test case's
  `file` attribute, then its `classname`, and only a name that is a source-file path counts: a
  dotted module name such as pytest's, a describe title such as jest-junit's, or a package path
  files the test under no file, so the story is rejected.
- **`nexus implement` waits for GitHub to report the pushed head before each test run.** Right
  after a push GitHub can still report the old head, and the test run then refused and stopped the
  run. The command now polls the pull request head after every push, the push after a fix round
  included, and starts the test run once the head is the pushed commit. If that does not happen
  within 3 minutes, the run stops and names the pushed commit, the head GitHub reported and the
  timeout.

## 1.29.0

- **Breaking: `epic` and `decision-record` attach `--assets` files as GitHub issue artifacts, not
  into an asset store.** No setup is needed. The issue is filed with each local path in its body,
  then `nexus assets attach` creates one artifact per file and edits the body once to point at
  them. An HTML mockup opens as a page on GitHub with no renderer to host. A picture becomes a
  document carrying it, and an inline image becomes a link to that document. A file an issue
  artifact cannot carry, such as a `.zip`, stops the run before drafting. So does a `gh` without
  `gh issue artifact`. A decision record gets its artifacts while it is still open, before it can
  be approved. A revised file with an unchanged name gets a new artifact, so a superseded record
  still links to what its approver saw. If attaching fails after filing, the body keeps its local
  paths. Re-run the printed command; it reuses artifacts already made.
- A link title survives the path rewrite: `![f](a/flow.png "Flow")` becomes `[f](<artifact address> "Flow")`.
- **Breaking: `asset-store`, `asset-size-cap` and `asset-renderer` are removed.** A `settings.yml`
  or hub `workspace.yml` that still declares one stops every stage that reads the settings, naming
  it as an unknown key. Delete the keys. Issues filed earlier keep their links into the old store;
  no stage rewrites them. The self-hosted HTML renderer is gone; a team running one can retire it
  once nothing links to it.
- **Breaking: `nexus assets resolve`, `publish`, `visibility` and `rewrite` are removed.** Use
  `nexus assets check`, `attach` and `add`.
- **`/nxs.hld` attaches its page to the decision record as an issue artifact** and links it from
  the same dated comment. It no longer needs an asset store. `nexus implement` reads the page from
  that artifact; an HLD comment that still links to a store page is reported as unreadable, and
  `--record-only` or a fresh `/nxs.hld` run gets past it.

## 1.28.0

- **`/nxs.fix` and `/nxs.intake` record a member's pull request from the hub.** Run from the hub,
  `nexus pr-worktree range --pr owner/repo#N` (or the pull request's URL) now reads a declared
  member's merged pull request in that member's checkout. Before, it took a bare number only and
  read it in the hub, so every member pull request failed and the range had to be typed in by
  hand with `--range`. Its output now also names `checkout`, the path where the range's commits
  live. Both lanes run their trunk check and their diff there, because the hub holds none of a
  member's commits. An undeclared repository is refused as `undeclared-member`. Running the lanes
  inside a member checkout is still refused. A comma-separated `--pr` list still takes bare
  numbers only. The entry these lanes write drains through `/nxs.distill` as before.

## 1.27.5

- **`nexus implement` works from a fork checkout.** When `origin` is your fork and the pull
  request belongs in the repository gh resolves (for example the one your `upstream` remote
  names), the run failed at the pull request with "Head ref must be a branch". It now names the
  pull request's head in your fork (`you:nxs/epic-N`). It also cuts the run branch from that
  repository's base branch, not your fork's possibly older copy. It finds an open pull request
  only when its head is in your fork, never another fork's branch of the same name. A checkout
  whose `origin` is the pull request's repository works as before.

## 1.27.4

- **`nexus distill` runs its claude session in auto permission mode by default,** instead of
  `bypassPermissions`. It refuses before any session when auto mode is not available to your
  account; pass `--permission-mode <mode>` to choose another. Codex runs are unchanged.
- No change to how any pipeline stage behaves.

## 1.27.3

- **`nexus discover graph` keeps every label inside its box.** A long ticket title, fog entry or
  destination ran past its box and over the neighbouring column. Labels now wrap onto two lines
  and end in an ellipsis when cut; hovering a box still shows the whole text. Boxes are a little
  taller to fit the second line.
- No change to how any pipeline stage behaves.

## 1.27.2

- **`nexus implement` no longer opens an empty pull request when the run branch already exists
  locally with no commits.** A branch made at the base tip (by a workspace tool, for example) and
  never pushed was taken for unpushed work. The run pushed it and tried to open a pull request
  before building any story, and GitHub refused with "No commits between". The run now goes
  straight to the first story.
- No change to how any pipeline stage behaves.

## 1.27.1

- Every `nexus` invocation now prints its release version in gray before the command runs.
- No change to how any pipeline stage behaves.

## 1.27.0

- **Commands run from a git worktree now find the workspace hub.** `nexus implement` and every
  other command stopped with `missing-hub-checkout` when run from a linked worktree, because the
  hub was looked for beside the worktree. A worktree now also looks beside its primary checkout.
- **Each engineer can say where their checkouts live, in gitignored `.local.yml` files.**
  `hub.local.yml` (beside `hub.yml`) sets `hub.path` for a member; `workspace.local.yml` sets
  `members.<name>.path` for a hub; `settings.local.yml` overrides `settings.yml` key by key. A
  worktree uses its primary checkout's files. The `missing-hub-checkout` message names the file to
  write. A `.local.yml` file alone never makes a repo a hub or member.
- **`/nxs.setup` adds the `.local.yml` config files to `.gitignore`.**

## 1.26.3

- **Codex fix rounds use the planning model when one is set.** If Codex has only an implementing
  model, story sessions still use it and fix rounds now pass no model, leaving selection to the
  Codex harness. Claude Code model selection is unchanged.
- No change to how any pipeline stage behaves.

## 1.26.2

- **`nexus implement` no longer stops at the first story with "Goal condition is limited to 4000
  characters".** On Claude Code, each story, fix and as-built session now gets a short goal and reads
  the rest of its instructions from a git-ignored file beside the resolved epic. Codex runs are unchanged.
- **`nexus implement` and `nexus distill` report a session that Claude Code refused to run as failed,**
  with the reason it gave. Before, `nexus implement` said only that the session made no commit.

## 1.26.1

- No change to how any pipeline stage behaves.
- `nexus version` warns when the Nexus GitHub repository has a newer release of the CLI.

## 1.26.0

- **`/nxs.discover` can draw a discovery as one graph.** `nexus discover graph <folder>` writes one
  SVG of the whole discovery under the gitignored `.nexus/tmp/discovery-graph/` and prints its path.
  The destination sits at the far left and every ticket appears once, with its number and title, one
  column past the deepest ticket it waits on. A new ticket never moves the tickets already drawn. Two
  tickets with the same number are both drawn and flagged. A missing folder, an unreadable ticket or
  an edge to a ticket that does not exist stops the command and leaves the previous drawing as it was.
- **The discovery graph shows each ticket's state.** Resolved, open and claimable, open and blocked,
  claimed and ruled tickets each differ by fill, outline, dash or strike as well as by colour, so a
  reader who cannot tell colours apart still reads them. A claimed ticket shows its owner's login, an
  inferred question carries a mark, and the last resolved ticket carries a star. The drawing has a
  light and a dark palette and a legend.
- **The discovery graph shows where fog remains and what was ruled out.** Each "Not yet specified"
  entry is a dashed node. An entry ending in `{off: ticket-<nn>-<slug>.md}` hangs off that ticket;
  any other entry, including every entry in an older discovery, hangs off the destination.
  Out-of-scope entries are listed in a box beside the graph, with no edges.
- **`/nxs.discover` records which resolution made each ticket statable.** Tickets written at start
  carry `origin: none`. A ticket graduated from fog names the ticket just resolved and any other
  resolution it needed, and new fog that hangs off a ticket ends with its `{off: …}` tag. The graph
  draws origin edges solid and blocking edges dashed; an older discovery draws its blocking edges only.
- **`/nxs.discover` keeps the graph current and drops its status lines.** Start draws the graph after
  its commit and reports the drawing's path. Resume redraws before choosing a ticket, so tickets
  pulled from another clone show, and again after its commit. It never asks whether to redraw and
  never opens the file. The start and resume reports no longer list ticket counts or open and
  blocked tickets; the drawing shows them.
- **At resume, the lead picks the next ticket.** `/nxs.discover --resume` no longer picks a ticket
  itself. With more than one claimable ticket it asks, offering up to four by number and title as the
  drawing shows them: the ticket that continues the last resolved line first, then the least
  explored. Any other ticket can be named by number. With one claimable ticket it asks nothing. A
  named ticket that is blocked, freshly claimed or shares its number with another is refused with the
  reason. `nexus discover choice <folder> [--name <nn>]` computes the options and writes nothing.
  Each resolution now records `resolved_at`.
- **The lead can end a line of decisions early.** At the resume choice, answer
  `rule <nn> out: <reason>`; with one claimable ticket, run
  `/nxs.discover --resume <folder> <nn> rule: <reason>`. The session shows the open tickets and fog
  that only this ticket leads to, then rules them all beyond the destination in one commit, as the
  session's one decision: each ruled ticket is resolved with `ruled: true` and one `Ruled out:` index
  line, and the fog moves to out of scope. Tickets another open line still leads to stay open.
  `nexus discover choice <folder> --rule <nn>` computes that set. Close counts a ruled ticket as
  resolved.
- **`/nxs.epic --discovery` skips ruled tickets.** A ruled ticket counts as resolved for the finished
  check, but its decision is never copied onto a stub, a stub gist comment or the epic gist comment;
  it is shown only as deferred scope at the gate. A discovery whose tickets are all ruled files
  nothing and is pointed at `/nxs.discover --close`.

## 1.25.0

- **`nexus implement` hands every session the resolved epic as facts.** The command already
  resolves the epic before any agent runs. It now writes the resolved epic to
  `.nexus/tmp/epic-<N>/implement-epic.md`, its own copy that analyze never rewrites, and tells the planning, build, as-built and fix sessions where that
  file is and which issue is the decision record, or that the epic has none. Each analyze round
  is told the same facts after its slash command and still resolves the epic itself, live. No session runs the
  epic resolver itself or loads its skill any more. A resolver failure stops the run in preflight
  with the resolver's own diagnostic, as `nexus epic-resolve` prints it. If git does not ignore that
  file, the existing uncommitted-changes refusal names it; add `.nexus/tmp/` to `.gitignore`.
  The build builds the epic as it stood at preflight: an issue edited during the run is not picked
  up by a story or fix session. Analyze still reads the live issue graph, as it always has.
  No shipped stage or skill names the resolver's skill any more; each place that resolves an epic
  names the `nexus epic-resolve` command, and a test keeps it that way.
- **`nexus implement` builds each story in its own session.** The command starts one fresh agent
  session per story that has no commit yet, in blocked_by order, and each session's prompt names
  only that story and the committed stories it waits on. A story is no longer written by a session
  that carries every earlier story in its context; it sees them only through the branch. When a
  session ends, the command reads its outcome: a blocked story stops the run before the next one and
  says what blocked it. Otherwise the command checks the story's commit and pushes it before the next
  story starts; the draft pull request opens at the first story. A commit made during a session is
  no longer pushed while the session runs. A re-run starts sessions only for the stories still
  missing. Claude and Codex runs go through the same loop. `--turns` now caps each story session.
- **`nexus implement` checks each story's commit itself before the next story starts.** A story
  counts as done only when its session made exactly one new commit, that commit's Closes line names
  that story and no other, the story commit rules still pass, nothing is left uncommitted, and the
  declared test command exits 0 in the checkout at that commit. Only then is the commit pushed. This
  suite run is local and posts no test-run comment, so each story adds one full suite run to the
  run's time. When a check fails, or a session ends blocked or fails, nothing of that story is
  pushed: the command moves the local run branch back to the last checked commit and keeps the
  rejected work, uncommitted edits included, under `refs/nexus/rejected/epic-<N>/story-<S>`, which
  the stop message names. Read it with `git log refs/nexus/rejected/epic-<N>/story-<S>`. A re-run
  builds that story again. This is the first time the command moves a local branch pointer; it
  never rewrites the remote branch. If a story session pushed the run branch itself, the run stops
  and names the commit to reset the remote branch to.
  A re-run applies the same check to every commit the local run branch holds and the remote does
  not, as a run stopped during a story's suite leaves one, before any agent runs: the declared test
  command runs at each of those commits, and they are pushed, and the draft pull request opened,
  before the first story session. A story commit that fails is set aside the same way, under its
  story's `refs/nexus/rejected/...` reference, and the run stops; a re-run builds that story again.
  A follow-up commit that claims no story and fails stops the run without moving the branch.
- **New model defaults for `nexus implement` on Claude Code: story sessions run on Sonnet, fix
  rounds on Opus.** Story sessions now run on the implementing model, whose built-in is `sonnet`.
  Fix rounds move from the implementing model to the planning model (built-in `opus`), beside the
  retroactive planning and as-built sessions. A Claude run with no model set now passes a model to
  each of these sessions, which it did not before. To choose other models, set
  `implementing-model` or `planning-model` in the `claude` section of the settings, or pass
  `--implementing-model` or `--planning-model` for one run; Claude fix rounds follow the
  planning model. In Codex, fix rounds used the implementing model when no planning model was
  set. `--planning-model` no longer needs
  `--retroactive`. A model passed after `--` still wins for story sessions and fix rounds. Codex has
  no built-in: with nothing set in its section, no model is passed, as before. Analyze still gets no
  model from the command. Before any session starts, the run prints each stage's model and where it
  came from.
- **The `nxs-epic-resolve` skill is now a short usage note.** It holds only how to call
  `nexus epic-resolve`: its flags, its JSON output and its exit codes. A session that still loads it
  pays for a few lines instead of the resolver's whole design rationale, which moved to the Nexus
  repository's documentation. What the resolver does is unchanged.

## 1.24.2

- **The `--pr` flow's built-in worktree base is per user.** With no `github.worktree-path`
  declared, worktrees now live under `<tmpdir>/nexus-pr-worktrees-<uid>` (the user name where the
  platform has no uid, as on Windows) instead of a single `<tmpdir>/nexus-pr-worktrees` shared by
  every account on the host. The first account to run the flow no longer owns the base and locks
  every other account out with `EACCES`. A declared `worktree-path` is unchanged, and cleanup still
  finds worktrees left under the old shared base.

## 1.24.1

- **Epic filing and issue references use Node to read JSON.** These workflows now run without
  a standalone `jq` installation.

## 1.24.0

- **`nexus implement` names a test after every guarantee of the approved decision record.** The
  build stage now writes at least one test per guarantee, including those under "Existing
  behaviour to preserve". Each test's name carries the epic's issue number, a colon and the
  guarantee's ID, such as `1087:G3`. A bare ID such as `(G3)` counts for nothing, because guarantee
  IDs restart at G1 in every record. A guarantee about pure logic gets a property test, written with
  the test tooling the repository already has; the build adds no dependency for it. A retroactive
  run is exempt, because its guarantee IDs do not exist until after the build.
- **`nexus implement` refuses to start without a declared test command.** Name one with
  `--test-command` or declare `test-command` in the settings before your next unattended run. The
  implementation agent no longer finds and names a suite itself. The command is fixed before any
  agent runs, so a settings change during the run does not change what runs.
- **Nexus runs the test suite itself with the new `nexus test-run --pr <N>`.** It runs the declared
  test command at the pull request's head on a clean checkout and posts the result on the pull
  request as a marked comment: the head, the command, the exit status, whether a report was produced
  and the outcome of each test named after a guarantee. It reads the command from the base branch's
  settings unless `--command` names one. It refuses, running and posting nothing, when the base branch cannot be fetched or its settings are invalid. Point your runner's JUnit-style reporter at the path in
  `NEXUS_TEST_REPORT` to get per-test outcomes. `nexus implement` calls it before every analyze
  round, including a run that built nothing. A failing suite stops the run and leaves the pull
  request a draft, and the pull request is marked ready only when a passing result exists for the
  newest verdict's head. A test-run result that appears during an agent stage stops the run, the
  build stage included whenever a pull request is already open during it. When the suite fails and
  the result cannot be posted, `nexus implement` reports that the result could not be posted
  instead of pointing at a comment that does not exist. Fix rounds are told the same
  named-test form as the build stage.
- **`analyze` checks each guarantee's named tests before it judges conformance.** On a pull request
  it first runs the new `nexus test-check`, which reads the newest test-run result for the
  analyzed head, from an author a verdict is read from (a result whose author association is not
  stated is read, as a verdict is). A named test that was skipped, disabled or not run counts as no
  evidence, with its reason; a test file that carries a tag but has none of its tests in the report
  is named as not run, even when another file's test with the same tag ran. A recorded outcome
  other than passed or skipped counts as failed, so it cannot hide a failure. The reviewer decides which changed files
  alter how the suite runs, and a guarantee still fits when one of its passing tests is sound and
  another was weakened. A named test present at the base but missing at the head, and a tag naming a guarantee the
  record does not carry, are each a low finding that never blocks. When the suite passed, a
  fresh-context reviewer that never sees the build transcript judges whether each guarantee's tests
  assert, were not weakened, and exercise its text, with one reason per guarantee, and it is shown
  every change to how the suite runs. When the suite failed, the reviewer does not run. The check is
  recorded in the verdict for the same head. An answer-recording run on a moved head needs a new
  test-run result; without one every guarantee is judged. That run passes `--since <earlier head>`
  to `nexus test-check`, which names the guarantees to judge again in `rejudgeGuarantees`: every one
  when a suite configuration file changed between the two heads, else those whose named test files
  changed (in the earlier verdict's check or the new one), whose passing tests differ, or that have a
  passing named test and no earlier fit to keep. A check finding an earlier verdict marked not found
  is found again when it recurs, and is marked not found when the check stops reporting it. The
  check's low findings are recorded in the verdict on that run too, once each. A moved-head check
  made without `--since` is refused (`test-check-not-since`) and writes nothing. When an earlier
  verdict has no check and none is given, every guarantee is judged and the verdict names
  `nexus test-run`, also when no result rows are shown. A guarantee that no longer fails clears its
  failing note: a departure the check made is marked not found, and a note merged into another
  departure is removed, and the severity returns to what it was before the failing test raised it. On an
  unchanged head, an earlier verdict that has no check records the check given with `--test-check`,
  or none. A report file that is not a source path (a describe name, as some runners
  write) counts its tag as run in every file. A guarantee row written as "G3 — text" is marked, and
  read by close, by its leading ID. A failing note names the head the test failed at, so a
  departure carried to a moved head stays true. The test check records, per guarantee, when the
  earliest trusted test-run result for the head showed its named test failing. On a departure
  carrying a failing-test note, an acceptance posted before that time is set aside, because it
  was given before the failure was shown: the departure is open and critical, and the verdict
  lists the answer as not applied, in words. An acceptance posted after it applies, and a later
  re-run that fails the same test does not move the time. When the test passes again the note
  goes and the earlier acceptance applies again. A check recorded without the time sets nothing
  aside. Only the notes the toolkit writes count as failing notes. `nexus test-check --since <head>` (a short SHA works) is refused
  (`since-mismatch`) when that head is not the one the newest verdict analyzed, and names the right one. The no-result
  note says to run `/nxs.analyze --pr <N>` as a full run, not `--resolve`. A guarantee row that
  names no guarantee, such as a concept invariant, carries no evidence mark. The reviewer is
  recorded as skipped when no fit was given or kept.
- **The `nexus test-run` comment lists every named test.** Inside a collapsed block, each named test
  shows its outcome, failed first, then skipped, then passed, with test names escaped so a name
  cannot break the comment, forge its marker or mention a user. The list stops with "and N more"
  to keep the comment under the platform's size limit. The encoded result stays complete and is the
  authority.
- **`nexus verdict-items` refuses a draft whose `testFit` leaves out a guarantee.** Every guarantee
  with a passing named test needs a fit from the reviewer, or an earlier fit that the run is allowed
  to keep. The command names the missing IDs, exits non-zero and writes nothing, instead of marking
  the guarantee `judged` without a word.
- **The `analyze` verdict marks each guarantee `tested`, `judged` or `failing`.** The mark is
  computed from the test-run result and the test check by one rule, never written by the model:
  `failing` when a named test failed at the analyzed head, `tested` when a named test passed and
  the check accepted it, and `judged` otherwise. The verdict shows it as its own column beside
  analyze's code reading, which still judges every guarantee as held, broken or unconfirmed. A
  failing named test is reported as one critical departure from its guarantee, citing the test. A
  pull request built by hand gets the same rule; with no test run for its head, every guarantee is
  `judged` and the verdict names `nexus test-run`. A verdict written before this release reads as
  before.
  The verdict's collapsed Evidence section shows, per guarantee, the test counts, the fit, every
  failing and rejected test, and at most three passing test names ("…and N more"); the verdict's
  recorded block keeps every name. A verdict still over the platform's size limit drops those
  sampled names, then says so in a note, before it is refused.
- **`nexus close` writes one evidence line per guarantee into the close record and the close
  comment.** Each guarantee takes its mark from the newest verdict that covered it, and reads
  `judged` when none did, so the epic's `judged` list reaches `distill`. Close refuses nothing
  because of a mark. An epic whose verdicts carry no marks gets all-`judged` lines; a record with no
  guarantees (old format or none) gets no evidence section.
- **`implement` commits a later fix as a follow-up that claims no story.** The build stage puts a
  change made after a story's commit, even a fix to an earlier story, in its own commit with no
  `Closes`, `Fixes` or `Resolves` line. Each story keeps exactly one claiming commit; a second claim
  still stops the run.

## 1.23.0

- **`fix` reads why the change mattered from the pull request before it asks.** When the pull
  request description or the referenced issue states the reason, `fix` drafts it in one sentence,
  names its source, and asks you only to confirm or correct it. When nothing written states why, it
  asks the open question as before. It still never takes the reason from the diff. The confirmed
  reason is the decision log entry `distill` later appends, so it is still a person's words.
- **`fix` links the feature issue the pull request already references.** In a repository that
  records features as issues, when exactly one issue the pull request closes or names, or the
  referenced issue names, is a feature issue, `fix` uses that feature without asking and records
  its number as `feature_issue` in the entry. When several match, it asks which one. When none
  does, it asks for the feature as before.

## 1.22.0

- **When `distill` blocks an entry because its decision record was revised after close, it now
  names the recovery `nexus close --recover` runs.** The block message tells the lead to re-approve
  the record, give each merged pull request a verdict against the new revision or a trusted waiver,
  and run `nexus close --recover <epic>`. It no longer tells the lead to re-stamp the record hash by
  hand. `decision-record` names the same recovery when it revises the record of a closed epic.
- **`epic` hands its planning gate the draft epic and its source, and the gate reads them
  directly.** The gate no longer looks for an epic inside a queue entry, which does not exist
  until close.
- **The product-manager agent that `council` and the other stages call is now chosen by its full
  description.** It recommends `/nxs.epic` and `/nxs.decision-record` for significant decisions,
  instead of decision and feature files in the docs tree, and it looks for prior decisions in the
  record sub-issues of related epics.
- **The asset-store and document-link guidance that `epic`, `decision-record` and `hld` load now
  carries a description,** so Claude Code lists each one by what it does.
- **`/nxs.code-review` groups and numbers findings through `nexus review-rank`.** The review still
  rates each finding on the same four scales, and says whether its fix needs a decision or rests on
  a judgment call. The new command applies the fixed group rules and numbering order and recommends
  the verdict, so the same ratings always give the same groups, numbers and recommendation. The
  installed `nexus` must be this release or later. `nexus review-rank` refuses a `needsDecision`
  or `judgmentCall` value that is not `true` or `false`, instead of reading it as false.
- **`distill` in a hub now finds the member repositories when the session starts inside close's
  worktree.** It takes the hub root from the hub repository's main checkout, not from the folder
  the session started in, so a run started inside the worktree no longer stops with
  `missing-checkout`.
- Every stage's instructions now state each rule as it stands. They no longer cite Nexus's own
  issue numbers, which in an adopter's repository point at the adopter's own issues, and no longer
  describe a rule as a change from an earlier version. No stage decides anything differently.

## 1.21.0

- **`nexus distill` now runs in a workspace hub.** Run it from the hub's own checkout, as in a
  single-repo checkout. The session starts in the hub's checkout and runs `/nxs.distill` on the
  worktree `nexus close` prepared, unattended, because the member repositories sit beside the hub's
  checkout and not beside the worktree. A member checkout is still refused, and the refusal now
  names the hub as the place to run it.
- **`distill` in a hub reads each member repository's changes from the checkout beside the hub,
  also when it is given a worktree path.** Before, a run given close's worktree could look for the
  member checkouts beside that worktree and stop because they were missing.

## 1.20.0

- **Breaking: `features-as-issues` is removed and `github.features` is the only way to record
  features as issues.** A `settings.yml` that still declares `features-as-issues` stops every stage
  that reads the settings, naming it as an unknown key. To keep features as issues, delete the key
  and set `github.features` to `types` or `labels`, and name the type in `github.feature-type` for
  `types`.
- **Breaking: any key the `github:` block of `settings.yml` does not support stops the run.** The
  stage names the key as unknown instead of ignoring it, as the workspace manifest already did. A
  misspelt key used to fall back to the built-in silently.
- **Breaking: a workspace manifest that declares `features-as-issues` is refused.** The manifest
  check names the key as unknown. Declare `github.features` on the hub instead.
- **Breaking: a `github.features` value other than `docs`, `types` or `labels` now stops every
  stage that reads it,** naming the setting and the value. `nexus close` and the kind rule
  `/nxs.analyze`, `/nxs.decision-record` and the epic resolver share used to read such a value as
  `docs` silently; only `/nxs.epic`, the listings and the migration stopped.
- **Breaking: `/nxs.epic` no longer has a `no-marker` outcome.** That answer existed only for the
  removed switch on a repository filing by issue type with no feature type named. Such a repository
  now sets `github.features: types`. `/nxs.epic`, `nexus feature-issue features`, `epics`, `stubs`
  and `migrate` then exit 1 before filing or listing anything, naming `github.feature-type`, until
  the type is declared.

## 1.10.0

- **`nexus epic`, `nexus decision-record` and `nexus analyze` start their stages from the shell.**
  Each runs one interactive Claude Code session in the lead's current checkout and hands it the
  matching slash command with the arguments typed, unchanged and in the order typed; the lead answers
  the stage's gates in that session, as before. `nexus decision-record` takes the epic as `N` or
  `'#N'` and starts the same session either way. A verb with nothing to start refuses, names its
  usage and starts no session.
- **Those three stages run on the planning model.** The session takes the planning model the
  `claude` section of the settings declares — Opus unless another is set — so one setting governs
  these commands and the planning session of `nexus implement`. `--planning-model <model>` names
  another model for one run, and never reaches the stage's arguments. A model value that starts with
  a dash, holds whitespace or is empty refuses the command before any session starts.

## 1.9.0

- **`/nxs.epic`'s final read-back now confirms the feature issue it filed is closed.** It passes the
  new `--filed` flag to `nexus feature-issue check-related`, which then reads the feature issue's
  state and exits 1 while it is open, so the run reports incomplete. A reused feature issue is never
  checked for state.
- **A `github.features` value other than `docs`, `types` or `labels` now stops the run** with
  nothing filed, naming the setting and the value. It used to fall back to the docs tree silently.
  The feature lookup answers `unknown-mode`, and the listings and the migration refuse.
- **`/nxs.epic` no longer gives a feature README as its issue-link example.** In an opted-in
  repository the feature path points to no folder; link the feature issue by number instead.

## 1.8.0

- **Feature issues carry the feature mode's marker alone, whatever the epics use.** With
  `features: types` and labelled epics a new feature issue gets the feature type and no story label;
  with `features: labels` and typed epics it gets the feature label and no Story type. The filer
  takes a new `--classification types|labels` flag that `/nxs.epic` and the migration pass.
- **`nexus feature-issue migrate` refuses under `features: types` when the epic repository lacks
  the named type,** filing nothing, instead of filing untyped.
- **A migration whose close of a filed feature issue fails reports incomplete and exits 1.** A
  repeat closes the open feature issue its own ledger records, and files none. A repeat that cannot
  close that issue reports incomplete even when the new feature issues it files succeed.
- **A workspace hub can declare `github.features`** in its manifest, once for every member, as it
  can `features-as-issues`.
- **`nexus close` names the feature issue on the stubs it files in a repository opted in through
  `github.features`** as well as through `features-as-issues: true`.

## 1.7.0

- **New setting `github.features: docs | types | labels`** chooses how features are recorded.
  `docs`, the default, keeps them in the docs tree. `types` marks feature issues with the issue type
  `github.feature-type` names and no label, even when epics use labels; `labels` marks them with
  the feature label, even when epics use types. When `features` is set it wins over
  `features-as-issues`, which still works as before when `features` is absent.
- **Under `types`, `/nxs.epic` stops before approval and files nothing, not even the epic,** when no
  feature type is named or the repository does not have it. It never falls back to a label.

## 1.6.0

- **New feature issues are filed closed.** `/nxs.epic` and `nexus feature-issue migrate --apply`
  close each feature issue they file, through the new `nexus feature-issue close`, before filing
  the epic. A failed close still files the epic and reports the run incomplete; a repeat closes it.
  A reused feature issue keeps its state. Close existing open feature issues by hand.

## 1.5.0

- **`/nxs.epic` writes nothing to the tree in a repository with features as issues.** Filing an
  epic or stubs creates no feature folder, writes no feature README and adds no features index row;
  existing READMEs and the index are left unchanged and go stale. Without features as issues the
  tree is written as before.
- **`nexus feature-issue migrate --apply` adds one pointer line to each feature README** whose
  feature has a feature issue, naming that issue. A repeated run adds no second line; a run without
  `--apply` still writes nothing. Commit the change it leaves.

## 1.4.0

- **Before you upgrade an opted-in repository, run `nexus feature-issue migrate --apply` until it
  exits 0.** From this release, planning in a repository with features as issues stops reading the
  docs tree. A feature folder the migration never filed drops out of feature matching and out of the
  advisory agents' surveys. No command checks this for you.
- **`nexus feature-issue` lists features.** `features` lists every feature issue, open or closed,
  that records its feature, marking retired ones. `epics --feature <N>` and `stubs --feature <N>`
  list a feature's planned epics and its open stubs, found by the feature issue each body names.
  Without features as issues, each says it is off and reads nothing from GitHub.
- **`/nxs.epic`, `nxs-pm` and `nxs-architect` find features through that listing** in an opted-in
  repository, and read no feature README and no features index. `/nxs.epic` offers every listed
  feature, open or closed, names a retired one as retired, and reuses a confirmed feature's issue.
  Without features as issues they read the tree as before.
- **A feature path with no feature issue now gets one filed, README or not.** The lookup's
  `unmigrated` outcome is gone.

## 1.3.0

- **`nexus implement --retroactive` builds an epic that has no decision record.** With the flag and
  no record sub-issue, the run builds instead of refusing. An open record still refuses with the same
  message; an approved record builds as binding and the run prints one line saying the flag was not
  used. The pull request states that the epic was built without a decision record.
- **A retroactive run plans first.** A read-only planning session writes a plan on the harness's
  planning model — Opus on Claude Code unless settings or `--planning-model` name another — and the
  build uses it as guidance. A missing plan never stops the run; a planning session that changes the
  checkout does. The plan is quoted on the pull request so no line closes an issue or reads as an
  answer.
- **Settings gain a `claude` and a `codex` section** with `planning-model` and `implementing-model`.
  A configured implementing model (or `--implementing-model`) runs the implementation stage and fix
  rounds of every `nexus implement` run. With none set, runs pass the harness the same arguments as
  before. A model value that starts with a dash, holds whitespace or is empty refuses the run.
- **A retroactive run files and approves an as-built decision record** before its first review
  round, through `/nxs.decision-record --from <doc> --as-built <pr>`. The record opens by saying the
  run, not the lead, decided and approved it. A draft with anything only the owner can accept is not
  filed and the run stops. Run by hand without `--as-built`, the decision-record stage stops at
  every gate as before.
- **`/nxs.distill` keeps the attribution:** decision-log entries written from an as-built record say
  the retroactive run decided them, not the lead.

## 1.2.0

- **A re-run of `nexus implement` continues an interrupted run.** Run against an epic whose run
  branch already exists, it continues on that branch instead of refusing, and its first line says
  it is resuming. A branch that exists only on the remote is brought down; a local copy behind the
  remote is brought up to date. It stops before any agent stage when the local and remote copies
  have diverged, when the branch holds a merge commit or was not made on top of the base, or when
  the commits already on it break the story commit check, naming the commit and the rule.
- **A re-run builds only the stories without a commit.** The build stage gets the remaining
  stories in blocked-by order, told which blockers are already committed. When every story is
  committed it starts no build stage and says the test suite was not run. A commit that was on the
  branch when the run started and is rewritten stops the run.
- **A re-run continues the review rounds on the open pull request.** It reuses the branch's open
  pull request, starts with a full analyze, and posts no answer for an item an earlier run already
  answered.
- **Each story commit reaches the remote as it is made.** While the build stage runs, each commit
  that passes the story commit check is pushed, exactly as checked, and the first opens the draft
  pull request. Its status section lists built and pending stories. A commit that fails the check
  is never pushed: the stage is ended and the stop names the commit, the reason and any uncommitted
  edits left in the working tree. A failed push or pull-request call is retried at the next commit
  and once after the stage, then stops the run. When the open pull request cannot be read at the
  start of the build stage, the run stops; an answer line posted during the stage stops it too.

## 1.1.0

- **Existing feature folders move onto feature issues.** `nexus feature-issue migrate` prints the
  migration plan: the feature issue each folder under `docs/features/` already has, and the ones it
  would file. Nothing changes on GitHub until it is run again with `--apply`, which files each missing
  feature issue, open, titled with the feature's name and carrying its one-line capability statement.
  A repeat, or a run after an interruption, files only what is still missing. A folder two feature
  issues record, or one with no statement, is reported and gets no issue. The feature folders are
  only read. It refuses in a repository that has not opted in to features as issues. A later
  `epic` run for a migrated feature reuses its feature issue rather than reporting it unmigrated.
- **The migration also names each existing epic and stub's feature issue.** `nexus feature-issue
  migrate` places each epic and stub, open or closed, by the feature its own body records, and uses
  a feature README's epic list only for one that records none. With `--apply` it adds the feature
  issue number to the body, changing nothing else, and links the two as related. State, parent,
  labels and type stay as they were. A conflict, an unplaced issue or a missing link is reported.
  The rebuilt epic that `epic`, `analyze` and `close` read then names its feature issue.
- **`close` names the feature issue on the stubs it files.** In a repository opted in to features
  as issues, when the closed epic names a feature issue, every deferred-scope stub `close` files
  carries a `feature issue` line in its Meta, beside the feature path, and is linked to the feature
  issue as related. A failed link prints a warning and the close goes on, keeping every stub it
  filed. Without the opt-in, or for an epic that names no feature issue, `close` files its stubs as
  before.
- **A retired feature keeps its open issue.** Mark a feature no longer in use with the
  `retired-feature` label, or the label `retired-feature-label` declares. The migration still finds a
  feature issue that carries it and never adds or removes it.

## 1.0.0

- **Nexus is 1.0.** From this release the version follows semantic versioning against how the
  stages behave. A change that makes a lead run `epic`, `decision-record`, `analyze`, `close`,
  `distill` or any other stage differently in a way that breaks a working pipeline raises the
  major version, and its entry says what the lead has to do differently.
- **A repository can opt in to features as issues.** Setting `features-as-issues: true` in the
  publishing settings, or in a hub's workspace defaults, switches it on. With the setting absent or
  not `true`, every stage behaves as before and no issue is read as a feature.
- **A feature issue has its own marker.** An opted-in repository that files by label marks a feature
  issue with the `feature` label, or the label `feature-label` declares. One that files by issue type
  marks it with the type `feature-type` declares, and has no built-in type, so until it declares one
  no issue is read as a feature. An issue that also carries the epic, story, decision-record or
  initiative marker is read as that kind.
- **`epic-resolve` and `close` refuse a feature issue as an epic.** Handed a feature issue's number,
  `epic-resolve` stops with `is-a-feature`, and `close` stops saying the issue is filed as a feature,
  and both ask for one of the epics related to it. Before, a feature issue with no parent would have
  resolved as an epic with no stories.
- **`/nxs.epic` files a feature issue for a new feature in an opted-in repository.** Before the
  digest it looks for the feature's issue, and the digest and the stubs consent say whether a new one
  will be filed or which existing one is used. After approval the feature issue is filed first, open,
  into the epic repository even when stories file elsewhere, titled with the feature name and holding the capability statement, before the epic and any stub.
  A repeated run reuses it. A feature that already has a README gets no feature issue yet, and two
  issues recording the same feature stop the run with nothing filed. A repository that files by issue
  type and declares no `feature-type` gets one line saying so, and the epic is filed as before.
- **An epic and a stub name their feature issue and are related to it.** In an opted-in repository,
  every epic and stub `/nxs.epic` files under a feature with a feature issue (the deferral stub and a
  split stub's successors included) names it by number beside the feature path, and is linked to it
  by GitHub's relates-to relationship, never as its sub-issue. A promoted stub and an epic rebuilt
  from its number keep the same feature issue, and a second epic under the feature reuses it. The run
  then checks the feature issue's related list, and reports incomplete, keeping its run folder, when
  a link is missing; repeating it adds the link and files nothing twice.
- **`create-epic` and `create-story` link to a feature issue.** A draft or work item with
  `feature_issue:` is refused, with nothing created, unless that issue reads as a feature. After the
  issue is recorded the filer adds the relates-to link; a failed link warns and a re-run retries it.
- **New verb: `nexus feature-issue`.** `lookup` finds a feature path's issue; `work-item` writes the
  work item a new one is filed from; `check-related` confirms the feature lists every filed issue.
## 0.138.0

- **An edited initiative context can be accepted instead of reverted.** `/nxs.decision-record` and
  `/nxs.epic` used to stop on a changed context and tell you to edit it back to its filed text. Now,
  when you are there to answer, they show you what changed since filing and who changed it, and ask
  whether to accept it. Accepting rewrites only the context's hidden record, so later runs read the
  edited context and do not ask again. Declining stops the run as before. The same check runs
  directly as `nexus initiative-context restamp --issue <initiative>`, which previews the change,
  and `--accept <token>` with the preview's token, which records it.
- **Only an edit by someone with write access can be accepted.** An edit by anyone else, a missing
  part, an unreadable edit history, or a context that changed again after the preview still stops
  the run, naming why.
- **The changed-context stop names `restamp`.** `nexus initiative-context lookup` now names the
  restamp command as the way to accept a deliberate edit, and the edit history as the way to restore
  an accidental one.

## 0.137.0

- **Breaking: `nexus seed-templates` is retired.** With or without arguments it writes nothing,
  says that templates are read from the installed release, names `nexus template-path`, and exits
  non-zero, so a script that still calls it notices. Remove the call.
- **Existing template folders are left in place, no longer read, and may be deleted.** No stage
  reads the decision-record or standards templates from a repository's `.nexus/config/templates/`
  folder any more. The folder's other files, such as the workspace and hub templates, are read and
  written as before.
- **A release always ships every template a stage asks for.** The release build now stops when a
  stage asks `nexus template-path` for a template the release does not ship, or reads a release
  template from a repository's template folder.

## 0.136.0

- **`/nxs.setup` generates standards from the template in the installed release.** It asks
  `nexus template-path` for the standards template in its prerequisites, before it writes anything,
  and stops with the lookup's message if the lookup fails. A failed lookup now stops the whole
  setup run, not only the standards step.
- **Setup no longer seeds templates into the repository.** It runs no seeding step, creates no
  `.nexus/config/templates/` folder, and its completion report names no template step. A template
  folder a repository already holds is left exactly as it is.

## 0.135.0

- **`/nxs.decision-record` now drafts from the templates in the installed release.** It asks
  `nexus template-path` for the approval-first template, or for the old-format template when it
  revises a record approved in that format. A repository needs no template folder of its own, and
  a template change reaches every repository with the next release.
- **Breaking: a repository's own decision-record template copies are no longer read.** The copies
  under `.nexus/config/templates/` stay where they are, but local edits in them no longer apply, and
  nothing at run time says so. Carry any tuning you depend on into a request to change the release
  template.
- **The stage no longer stops on a stale template copy.** The checks for a copy without a
  Guarantees section, for a copy with its sections out of order, and for a missing old-format copy
  are gone, and so is the advice to move a copy aside and seed again. The stage now stops only when
  the template lookup fails or prints nothing, and reports why.
- **New: `nexus template-path <name>`** prints where the installed release keeps a stage template.
  On a maintainer's pointer install it answers from the checkout, so a template edit is live with no
  rebuild. It never answers from the repository and never falls back to another source.

## 0.134.0

- **Analyze, close and distill now read changes to the retired initiative folder.** The gates no
  longer leave an initiative context store out of the diffs they derive, so a branch that still
  commits a context folder shows that folder in its analyze verdict and its close record.
- **Breaking: `nexus initiative-context path` and `nexus initiative-context pointer` are gone.** No
  stage printed or used a context folder or its pointer sentence any more; both commands now exit
  with the usage text. An initiative keeps its context on its own issue, through `render`,
  `post-parts` and `lookup`.
- **Reading an initiative's context trusts exactly the authors close trusts.** `/nxs.epic` and
  `/nxs.decision-record` read a context part only from an owner, member or collaborator, by the
  same rule close applies, so the two can no longer drift apart.
- **`/nxs.epic` no longer says the lead commits an initiative's context folder.** Its overview now
  says the context stays on the initiative issue and nothing is committed.

## 0.133.0

- **No stage reads or writes an initiative context folder, and the folder store is retired.** The
  analyze, close and distill gates no longer list an initiative context store among the stores they
  leave out of a diff, and the repository no longer holds any initiative context. An initiative
  keeps its context on its own issue only. The legacy `.nexus/initiatives` folder stays out of
  those diffs, so a branch that still commits to it reads as before.
- **Posting an initiative context is safer to repeat.** A re-render clears the old part files, and
  posting a folder with no parts fails instead of reporting success. A large context never splits
  into a part over the comment limit, and a part whose trailing newline was trimmed still reads
  back without fusing two lines.
- **Naming the stubs in an initiative can no longer change its saved context.** `/nxs.epic` now runs
  `nexus initiative-context stub-numbers`, which replaces each `STUB-<NN>` only outside the
  collapsed context, so a later lookup never stops with `context-changed` on a valid initiative.
  The filing steps also say plainly that the filed body is the rendered one, not the summary.
- **Filing stories under an initiative no longer changes its saved context.** `nexus create-story`
  still turns each `STORY-` reference in the initiative body into its issue number, but it leaves
  the collapsed context as filed. A `STORY-` reference inside the context no longer breaks later
  lookups with `context-changed`, and one that names no filed story no longer makes the run report
  ⚠️ INCOMPLETE.
- **`stub-numbers` leaves `STORY-STUB-<NN>` alone.** A story ref that contains a stub key, in any
  letter case, no longer becomes a broken `STORY-#<N>`. A stub key in a range (`STUB-01-STUB-02`) or
  written `#STUB-<NN>` is still named, with a single `#`.
- **Posting context parts writes no file.** `post-parts` hands each part to `gh` on standard input,
  so an interrupted run leaves no context file in your checkout for `git add` to pick up.
- **A context that does not fit the filed body can be moved to comments.** `render` takes
  `--headroom <characters>`; `/nxs.epic` tells you to use it when the body is rejected as too long.
- **A very long line in a context reads back unchanged.** A line cut between two comments no longer
  gains a line break at the cut.
- **The excluded-stores note is accurate.** It now says four paths are withheld, including the
  retired `.nexus/initiatives` folder.

## 0.132.0

- **Planning and design now read an initiative's context from the initiative issue.** `/nxs.epic`
  planning a stub under an initiative, and `/nxs.decision-record` designing an epic under one, read the context from the issue
  whatever the state of your checkout, so a teammate can plan right after the initiative is filed.
  Only parts posted by an owner, member or collaborator are read, and the run says which comments it
  ignored. The run stops before drafting, naming the initiative and the part, when a part is missing
  or was changed after filing. Restore a changed part by editing it back to its filed text. It also
  stops if the initiative's comments cannot be read.
- **Breaking: an initiative whose body still names a context folder stops planning.** `/nxs.epic`
  and `/nxs.decision-record` now stop on an initiative filed by an earlier release, which points at a
  folder under `.nexus/initiatives/`, and they name that folder. To move on, put the folder's text on
  the initiative issue unchanged: run `nexus initiative-context render --body <the initiative body
  without the pointer sentence> --context <the folder's text> --dir <out>`, paste `<out>/body.md`
  over the initiative body, and delete the folder. A context too long for the body is posted with
  `nexus initiative-context post-parts --issue <N> --dir <out>`.

## 0.131.0

- **An initiative now keeps its planning context on its own issue.** When `/nxs.epic` files an
  initiative, the full context sits collapsed in the initiative body, below the context summary,
  when it fits. When it does not fit, the context is posted as numbered comments on the initiative,
  and the body says how many parts there are. The run writes nothing to the repository, names no
  folder, and no longer asks you to commit anything. Every part is posted and read back before the
  first stub is filed, and repeating an interrupted run posts no part twice. The body also carries
  a hidden digest of the context, so a later read can tell a part that changed after filing.

## 0.130.0

- **The analyze verdict no longer ends with an "Epic level" table.** On the pull request that
  completes an epic, that table repeated every guarantee already in the Evidence section and every
  "epic-level check not run" finding already under Needs action, so it ran long and split the
  review thread. It is gone. Each success metric now sits in the collapsed Evidence section, as a
  row named `Success metric: <metric>` with its result and evidence. A metric not moved, a broken
  cross-story guarantee and an epic-level check not run still appear above as items that block.

## 0.129.0

- **`nexus implement` now builds every story test-first.** The implementation stage writes the
  tests that pin a story's acceptance criteria before the code that satisfies them, then writes
  that code. It is told this is test-first, not test-driven development: no red-green-refactor
  cycle per small step. The full test suite must pass before each story's commit, and the stage may
  not weaken, skip or delete a test to get there. The fix rounds already worked test-first and are
  unchanged. The pull request that analyze judges now carries each story's tests alongside its code.

## 0.128.0

- **A member checkout now uses the hub's own settings.** In a multi-repo workspace, a publishing
  setting a member leaves unset (or empty) resolves in this order: the hub's own
  settings, then the hub manifest's `github:` defaults, then the
  built-in. A member's own value still wins. The hub's own setting wins over its manifest default,
  so a member resolves every unset key to the value the hub checkout resolves. A key the hub
  declares in its own settings no longer needs to be on the manifest allowlist to reach members.
- **After upgrading, members may file with different values.** A member that relied on a built-in
  or on a manifest default now takes the hub's own settings. Its project, epic and story labels and
  decision-record marker can change on the first run. Check the hub's `settings.yml` before filing
  from a member.
- **Delete copied hub values from each member.** Before this release, `/nxs.setup` and the first
  `/nxs.epic` or story-filing run copied `classification` and `project` into the member's own
  settings. Those copies keep winning over the hub. Delete them from each member's `settings.yml`
  where they match the hub.
- **Setup and filing no longer copy hub values into a member.** `nexus config write-github` and the
  filers' first-run record skip any key the hub supplies; `write-github` names those keys in a
  `Left unset, supplied by the hub: …` line. In the hub checkout, setup no longer seeds a `classification` or `project` the manifest
  already supplies.
- **The test command never comes from the hub.** Each code repository keeps its own
  `test-command`. Neither do the docs root, templates or product context. A missing or unreadable
  hub checkout falls back silently to the member's value or the built-in, with the same exit code
  as before. A single-repo checkout and the hub checkout resolve every setting as before.

## 0.127.0

- **`nexus implement` now builds from the `/nxs.hld` page when the decision record has a current
  one.** Before any agent runs on an approved epic, the command reads the newest `/nxs.hld`
  comment on the record from someone who can speak for the repository. When its digest matches the record and its verdict is
  the clean verdict, the command reads the page at its pinned commit with the lead's own GitHub
  login, which works for a private store, and tells the agent to build from it. The record stays
  binding where the two disagree, and the page's open choices guide the build but bind nothing. A
  page rendered from an older record, or with any other verdict, is ignored with one output line
  giving the reason. A record with no such comment runs exactly as before.
- **New stops before the branch exists.** The run now stops when the record's comments cannot be
  read, when a current page cannot be read, when git does not ignore `.nexus/tmp/`, or when the
  page's local copy cannot be written. For an
  unreadable page it asks whether to build from the record alone: re-run with the new
  `--record-only` option to do so, which skips the page and says so in one line.

## 0.126.0

- **The decision-record approval list now shows what each decision chose, above the alternatives it
  rejected.** Under every decision heading the list prints a `chosen:` line, and each refuted
  alternative starts with `rejected:`. Before, the list showed only the losers, and the reviewer had
  to open the draft to see what won. The stage must paste the whole list, not a shortened copy.

## 0.125.0

- **`nexus implement-epic` is now `nexus implement`.** The command takes the same arguments and runs the
  same way: `nexus implement <N>`. The old name is gone, so a lead or script that calls
  `nexus implement-epic` gets an unknown-command error and must switch to the new name.

## 0.124.0

- **New `/nxs.hld <epic>` renders an epic's design as a high-level design page and puts it on the
  decision record.** Run after `decision-record` has filed the record, it reads the epic, its
  stories and the record and writes one Markdown page. Every diagram is a Mermaid block: the
  architecture is a flowchart grouped by where each part runs, each mechanism is a sequence diagram
  or a decision flowchart, the data is an entity-relationship diagram and the delivery order is a
  timeline or a dependency flowchart, each with a legend line under it. People read the page
  rendered by GitHub, and an implementing agent reads the same text. The page also checks the
  design: every acceptance criterion as achievable or not, every decision and guarantee as kept or
  violated, every concept invariant the record does not change on purpose, every conflict between
  the record and the code, and every choice the record left open. The lead sees the page and the
  verdict before anything is written. On approval the page is published to the team's asset store
  through `nexus assets publish`, and `/nxs.hld` references it from the record with a dated comment
  holding the plain link to the page at its publish commit, whether the record is open or approved,
  so the record body and its hash never change. If the record is withdrawn, reopened or edited
  while the lead is at the preview, the run stops before publishing. It edits no epic, no story and
  no decision; a choice the record left open is listed for the lead to settle with
  `decision-record --revise`. It refuses to be the first step of a design: it stops while the epic
  has no record, or while the epic still carries the needs-design label that `decision-record`
  removes when it files the record.
- **`/nxs.hld` checks that every diagram parses before the preview.** The new `nexus mermaid-check`
  runs Mermaid's own parser over the page, including a diagram nested under a list item, and fails
  a diagram whose fence is never closed. A diagram GitHub would show as an error is fixed before the
  lead sees the page. The parser is not installed with Nexus. Install `mermaid` and `jsdom` beside
  it (`npm install -g mermaid jsdom`) or in the repository to turn the check on. Without them the
  preview says the diagrams were not checked, and the run goes on.
- **The published package declares `yaml`.** Three library sources under `dist/lib/workspace/` import `yaml`,
  but the package declared no dependencies, so a consumer that did not install `yaml` itself failed to load
  them. The package now declares `yaml` as its one runtime dependency. No stage behaviour changes.

## 0.123.2

- **Both stages read the initiative above an epic from the configured epic-repo.** Stub promotion and the
  decision-record stage now read an issue's parent, and the initiative itself, from the repository
  `epic-repo` names, on the host it names. They fall back to the checkout's own repository only when
  nothing is configured. Before, a checkout whose epic-repo named another repository read the wrong one:
  the stage stopped on an issue it could not find, or read an unrelated issue's parent.

## 0.123.1

- **The initiative consent question repeats the split table.** When the epic stage proposes an initiative,
  the question the lead answers now repeats the split table along with the objective, the order, the split
  reasoning, the deferred scope and the context summary. The kept context holds the split table, so the lead
  sees every part of it inside the question they answer.

## 0.123.0

- **The decision-record stage reads the initiative's kept context.** On every path, normal, `--from` and
  `--revise`, the decision-record stage looks up the initiative above the epic before analysis and reads
  its body and kept context as decisions already made. The record states each settled decision as decided,
  with its reasoning, instead of offering it as an open choice. A settled decision with no reasoning becomes
  an open clarification. Where the epic and the context disagree, the record follows the epic and names the
  departure. A checkout that lacks a context the initiative names stops the stage before drafting, naming
  the folder. An epic with no initiative above it runs exactly as before.

## 0.122.0

- **Planning a stub under an initiative reads the initiative's kept context.** Before drafting, the epic
  stage looks up the initiative above the stub and reads its body and every file in its context folder,
  including a folder a lead wrote by hand. That text joins what the lead asked for, so the draft can cite
  a decision the session already made. Scope stays bounded by the stub's own goal: work the context gives
  to a sibling stub goes under Out of Scope, naming that stub, and is never filed as a story. The reading
  list is still built from the stub alone.
- **The epic stage stops before drafting when an initiative names a context the checkout lacks.** It names
  the folder it expected; pull the folder, or restore it, and run again. An initiative with no kept context
  is read from its body alone, and the run says no additional context was found. A stub with no initiative
  above it is planned exactly as before.

## 0.121.0

- **The epic stage takes a design plan with `--plan <path>`.** A lead who planned an initiative in a
  session outside Nexus names the plan when running a decomposition. The epic stage checks the plan before
  drafting anything and refuses a missing or empty one, naming the file. The plan feeds the decomposition,
  so the split and the objective may draw on it, and the consent question names it beside the objective.
  When the lead accepts the initiative, the plan is kept word for word in the initiative's context. When no
  initiative is filed, the run says the plan was kept nowhere. Planning a stub and `--from` refuse the flag.

## 0.120.0

- **An initiative filed by the epic stage keeps the planning context that produced it.** When a lead
  accepts an initiative, the epic stage's consent question now also shows why the run split the scope
  this way, the scope it deferred, and the short summary the initiative body will carry. On acceptance
  the run keeps that gate-shown text, and in discovery mode every resolved decision in full with its
  reasoning, in a folder named for the initiative's issue number. The initiative body carries the summary
  and one sentence naming that folder. The run commits nothing: the report asks the lead to commit and
  push the folder. A declined initiative keeps nothing, and the lead's typed description is never kept.
- **Analyze, close and distill leave the initiative context store out of every diff they check**, as
  they already leave out the queue and the discovery folder. Close's range checks now leave out every
  pipeline store, the workbook included, from the same one definition.

## 0.122.0

- **`nexus implement-epic` fixes Critical, High and Medium items, and never a Low one.** A fix round is
  given each item's ID, severity, summary, fix text and location, and reads only what the item cites.
- **A fix round sorts every item before it edits anything.** When an item's fix would contradict a
  decision or guarantee of the record, or would be architectural, the round changes nothing and the
  command stops, naming each such item and its reason. A departure the verdict already marks as
  superseding a record decision stops the run before any fix round is spent.
- **The loop stops when a round leaves the same item IDs open**, instead of comparing counts, so a
  round that fixes one item and creates another still counts as progress until the round cap
  (`--rounds`, 5 by default).

## 0.121.0

- **`nexus implement-epic <N>` implements an approved epic unattended, in any repository that installs
  Nexus.** It replaces the two implement-epic shell scripts this repository kept, which are removed.
  Before any model runs it refuses an unapproved decision record, an epic that needs design and has no
  record, a dirty working tree, or an existing `nxs/epic-<N>` branch, and it creates that branch itself.
  The implementation stage can end blocked on a line beginning `Implementation blocked:`; the command
  then stops before it pushes. It pushes only when the branch has one commit per story, each claiming
  its story, in blocked-by order. It opens a draft pull request that claims every story, runs
  `/nxs.analyze --pr` after every round, and reads each round's items from the newest trusted verdict.
  It marks the pull request ready only when that verdict is for the head and has no open Critical, High
  or Medium item. Every stop exits non-zero, names the stage and the reason, and rewrites a run status
  section of the pull request body. The command posts an answer only when a person wrote its source
  before the run (a decision stub committed before the run), names that source, and stops the run when
  an answer line appears during an agent stage. Claude stages run in auto permission mode unless
  `--permission-mode` names another; the command refuses when auto mode is unavailable. `--harness
  codex` runs every stage under Codex with the same checks. The test command comes from
  `--test-command`, then the new `test-command` setting.
- **The product context's anti-goal and the project instructions name the exception** for this one
  optional command; no pipeline stage writes code.

## 0.120.0

- **`/nxs.code-review`, run ahead of `analyze`, writes its review for the pull request's author.**
  The review body opens with
  the verdict, the finding that drives it and which findings fit in this pull request, then gives a
  table of every finding with its four ratings, the body-only findings in full, and the suggested
  order. Each inline comment now says what goes wrong in a concrete case and how to fix it, or, for
  a follow-up item, suggests opening an issue. It never posts a one-click suggestion. Every value on
  the probability, fix effort and regression risk scales now has a definition, so two runs rate the
  same finding alike.
- **`nexus review-post` refuses a closed pull request and no longer counts a dismissed review.** A
  closed pull request gets no review (`pr-not-open`). A dismissed review of the lead's on the head
  no longer asks for a second-review confirmation. An inline comment on a file whose diff GitHub
  left out is named as such, instead of as a line outside the changed lines. When GitHub reports a
  failed post but a new review by the lead is on the head, it stops with `post-uncertain` and that
  review's link, and the code-review stage does not post again.

## 0.119.0

- **The distill stage names `nexus distill cleanup N` in every ending, and in its own report.** Each distill
  ending, success or stop, ends with the cleanup command for the epic, and a background run's final status
  line carries it too. The distillation's report, which an attended run prints and every ending quotes, now
  names the same command in place of the old worktree-removal command, with the epic's number filled in. The
  analyze flow and its worktree removal are unchanged. Refusals still stop before any session and name no
  cleanup, since no run started.

## 0.118.0

- **`nexus distill cleanup N` removes an epic's distill worktree.** It removes every worktree on the epic's
  distillation branches, whatever their date, prints each path, and then deletes the epic's distill run
  record. It refuses while a distill run for the epic is still running, names the process, and removes nothing
  then. It deletes no branch and no pull request, works from inside the worktree, and reads nothing from the
  network. With nothing to remove it says so and exits 0.

## 0.117.0

- **`nexus distill` takes a closed epic by its number.** The distill stage starts with `nexus distill N`,
  `nexus distill --epic N` or `nexus distill --pr <ref>`. A shell drops an unquoted `#N` as a comment, so
  quote it as `nexus distill '#N'`; the refusal says so. The epic form needs no pull request: the epic
  must be closed and close must have prepared its worktree, as before. A run started by epic number and a
  run started by a pull request of the same epic refuse each other while one is live. Re-run commands and
  refusals repeat the form the lead used. `--pr` works as it did.

## 0.116.0

- **`/nxs.analyze --pr` writes no verdict text of its own any more; the toolkit writes the whole
  published verdict.** The ID step (`nexus verdict-items --facts`) takes the run's judgments and
  facts and writes the visible text, the receipt and the judgments block in one step. The counts
  in the text, in the receipt and in the hidden data always agree, and the same judgments always
  give the same verdict, byte for byte. The review requests changes exactly when the step prints
  `blocked: true`.
- **The verdict on a pull request leads with what blocks.** Its first line says **Blocked** or
  **Clear to merge**, then the open count per severity. Items follow in four sections: needs
  action, worth a look, already answered, and no longer found.
- **Each open item says how to resolve it.** It shows its ID, severity and subject, what is wrong,
  a link to the file and line at the analyzed commit, and a fix. An item you can answer on the pull
  request also shows the exact answer line to paste and the `--resolve` command to run afterwards.
  The accept and waive lines stop after the colon, so you must write a reason before they apply.
  Draft every departure and finding with a `fix`, and a `location` when it has files.
- **Supporting detail is folded away.** The stories table shows counts only. The evidence per
  criterion sits in a collapsed section; draft it as each result's `evidence`. The epic-level
  results are one table with one row per check. The mode, the record and its hash, the head commit,
  the key decisions and the machine blocks sit in a collapsed run-details section. A section with
  nothing to report is not shown.
- **An open item judged in a run must carry what the verdict shows.** One that lacks a field is
  refused with `item-incomplete`, naming its ID, its subject and the field, and nothing is
  published. Items carried over from a verdict published before this release are shown without
  the fields they never had.
- **Text from the draft or from an answer can no longer change a verdict's structure.** Line
  breaks fold to spaces and markup is escaped.
- **A verdict over the platform's size limit names the longest draft fields to shorten**, by item
  ID, instead of asking you to shorten summary prose.
- **Every refusal of `nexus verdict-check` is corrected through the ID step.** Its remedy names
  the draft or the `facts.json` field to fix, then says to run `nexus verdict-items` again and
  check the body it writes. No remedy asks for a hand edit of the body any more.
- **The terminal report of `/nxs.analyze --pr` is the short completion report.** It links to the
  published verdict. A run without a pull request keeps its report and its result line.
- Verdicts already published keep working with `nexus close` and the merge pre-check.

## 0.115.0

- **`nexus distill` never reports success for a session that did not start.** If a distillation
  pull request is open by the time it checks, it now stops, names that pull request, and says this
  run did not open it.
- **Two `nexus distill` runs for the same pull request started at the same instant can no longer
  both proceed.** The second refuses, as it does when the first is already running.
- **`/nxs.distill <worktree-path>` keeps its run folder in the worktree from the first write.**
  Your own checkout gets no scratch files from the run.
- **`/nxs.distill` refuses a queue-entry path that lies inside another checkout by naming that
  checkout's root**, the path to pass instead.

## 0.114.0

- **`/nxs.distill <worktree-path>` runs an attended distillation of a close worktree from the
  session you already have open.** Pass the worktree `nexus close` prepared, from another checkout
  of the same repository. The run drains that worktree's one entry and opens its distillation pull
  request, as a run started inside the worktree does, with every gate where it stops today. Every
  write and commit lands in the worktree; your own checkout, including uncommitted work there, is
  left alone. A path that is neither a close worktree nor a queue entry is refused before any entry
  is read, naming what was found. Adding the worktree as a working directory saves a permission
  prompt on each edit.
- **The continuation report names `nexus pr-worktree remove <worktree>` as the cleanup command**,
  in place of a raw `git worktree remove --force`.

## 0.113.0

- **`nexus distill --background` returns at once and leaves the distillation running.** It names
  where the log and the outcome will be written, in the main checkout's ignored scratch area, so
  `git status` shows none of them. The run keeps going if the terminal closes. That terminal gets a
  status line every 3 minutes and a final line with the pull request URL or the stop. The outcome
  is the same as a foreground run's.
- **A second `nexus distill` for the same pull request refuses while the first is still running**,
  and names where that run's outcome will be written. A marker left by a run whose process is gone
  does not block.

## 0.112.0

- **`nexus distill` refuses to start when close's result does not hold.** Before any session
  starts, it refuses a hub or member checkout and names `/nxs.distill <worktree-path>` as the
  manual route. It refuses when the epic is still open, or when the distillation branch or the
  worktree on it is missing, and names `nexus close --pr <N>`. It refuses when the branch is not
  pushed, naming the branch, and when a distillation pull request from it is already open,
  printing that pull request's URL. A refusal changes nothing and exits non-zero.

## 0.111.0

- **New `nexus distill --pr <N>` distills a closed epic with one command.** After `nexus close`,
  it finds the worktree close prepared from any merged pull request of the epic, and runs
  `/nxs.distill --unattended` there with nobody answering questions. It reports success only when
  GitHub shows an open distillation pull request, and prints its URL. Otherwise it prints the stop
  and the distillation's final message, and exits non-zero. Every ending names
  `nexus pr-worktree remove <worktree>`. The log and outcome are kept in
  `.nexus/tmp/distill-run-pr-<N>/` of the main checkout. `--harness codex` runs it under Codex.
- **The unattended claude session bypasses permission checks by default.** The command prints the
  mode before every session, and `--permission-mode <mode>` chooses another for one run. Under
  Codex the default is the `workspace-write` sandbox.
- **`nexus close` now names the next step as `nexus distill --pr <N>`, or `/nxs.distill <worktree>`
  for an attended run.**

## 0.110.0

- **`/nxs.code-review` now posts the approved ranking as one pull request review, ahead of
  `analyze`.** After showing the ranking it recommends a verdict and asks the lead to choose request
  changes, comment, approve, or not to post. Nothing is posted without that choice. The new
  `nexus review-post` command then checks every inline comment and posts one review on the head
  commit. The review carries the ranking in its body, one inline comment per finding location
  inside the changed lines tagged with its finding number, and every other finding in the body.
  When any inline comment names a file not in the pull request, a line outside the changed lines,
  or text that is not on its line, it posts nothing and lists every problem. A second review by
  the lead on the same head commit is posted only after the lead confirms it. The lead then sees
  the review link, the inline comment count and the count of findings carried only in the body.

## 0.109.0

- **New `/nxs.code-review` ranks a pull request's review findings before `analyze`.** It runs
  Claude Code's own `/code-review` on the pull request, passing an optional effort level through
  and never its posting or fixing options. It moves each finding to its line at the pull request's
  head, rates it on probability, severity, fix effort and regression risk, and numbers it into
  four groups by fixed rules: fix in this pull request, fix if the author agrees, optional, and
  follow-up issues. A finding outside the changed lines is marked as body-only. When Claude Code's
  review cannot be run, it names what is missing and reviews nothing itself. Installing replaces a
  personal skill already installed under the same name.

## 0.108.0

- **Accepted outside-epic dependencies no longer block this epic's implementation.** The approval
  brief lists an ADDRESS risk delivered by another epic under "Delivered by another epic" when the
  record says the owner accepts the gap, with the delivering epic named. An unaccepted gap stays in
  "Resolve before approval", while "Before implementation" holds only plans this epic's team must
  make before its first story. `nexus razor-check --record` rejects an ADDRESS risk listed in
  multiple groups, and the unattended implementation run leaves outside-epic work alone.
- **A revision can re-group an approved record's risks without changing its design.**
  `/nxs.decision-record --revise` rebuilds the approval brief under the current groups and records
  each moved risk in the revision delta. Its decisions, guarantees and risks remain unchanged.
  `nexus razor-check --record` no longer reads a revision delta entry that names a moved risk as a
  second listing of it.

## 0.107.1

- **`/nxs.setup` names its missing-`CLAUDE.md` question as a gate.** When the project has no
  `CLAUDE.md`, setup still asks once whether to proceed or stop so you can run `/init`. Its opening
  now lists that question among its gates, so the shared continue rule treats it as a place where
  setup may stop for you.

## 0.107.0

- **`analyze` and `distill` give each story or entry to its own reader.** When a run covers more
  than one story or queue entry, each one goes to its own subagent, and the subagents run in
  parallel. This holds on every run, including the repeated `analyze` rounds during implementation,
  so token use grows with the number of stories. A run with one story or entry reads it itself, as
  before. A reader reads and reports. It writes no file, makes no commit and writes nothing to
  GitHub. An `analyze` reader judges one story's acceptance criteria. A `distill` reader derives one
  entry's diff again, still never on disk, and returns the behaviour changes and decisions it found.
- **The stage checks each reader's evidence before it accepts the report.** Every claim cites a
  location (a file and line, a diff hunk, or a decision ID in the record) and a short quote from
  it. The stage confirms each quote is really there. When one is not, the stage reads that location
  itself once, and marks the claim unconfirmed if it still does not hold. Severity, IDs,
  departures, guarantees, deltas, page prose, the checkpoint and publishing stay with the stage.
- **One table under Found.** `analyze` now shows its per-story results as a table: the counts of
  met, partial, unmet, contradicted and unconfirmed criteria, and the evidence locations, with no
  quotes so the review stays inside the platform's size limit. `distill`'s report ends with one row
  per entry: drained, blocked or skipped, the concepts it changed, and the decisions and diff
  locations behind them. The `distill` checkpoint and pull request body are unchanged.
- **Under Codex the readers run one after another,** and the report says so.

## 0.106.0

- **`analyze` and `distill` keep a run checklist that survives a context summary.** Once the stage
  knows its items, it writes a checklist into a run folder under `.nexus/tmp/runs/`: one line per
  story for `analyze`, one per queue entry for `distill`, and one line for the final write, which is
  publishing the review or opening the distillation pull request. A line is ticked only after that
  item's result is saved in the folder. A run whose context was summarized reads the checklist
  again, repeats no ticked item, and never publishes a second review or opens a second pull request.
- **The stage's working files move into that folder.** `analyze`'s record body, scope, judgments
  and review body, and `distill`'s per-entry files, deltas, run summary and pull request body now
  live in `.nexus/tmp/runs/analyze-pr-<N>/`, `.nexus/tmp/runs/analyze-epic-<n>/` or
  `.nexus/tmp/runs/distill-<subject>/`. `distill` never mistakes the folder for a queue entry, and
  an entry's diff is still never written to disk.
- **Every run starts the folder fresh, and a finished run removes it.** A local `analyze` run now
  writes working files into the checkout while it runs, and leaves no file behind once it finishes.
  A run that stopped early leaves its folder for you to inspect; the next run replaces it and never
  reads the old checklist.

## 0.105.0

- **`analyze` marks what it could not confirm, and says where it looked.** An acceptance criterion
  or a guarantee that the code `analyze` read can neither confirm nor rule out is now `unconfirmed`,
  never met, held, unmet or broken. Each one names where the stage looked, by file or by surface,
  and what would confirm it. This replaces "unverifiable here" for criteria, such as a threshold
  that needs a benchmark. Success metrics still say "unverifiable", which means a measurement after
  release.
- **Unconfirmed items are yours to check, and they never block.** They are listed under Blocked on
  me as checks you make by hand, and in full under Found. The severity line counts them on their
  own. They are left out of the open counts, so the receipt, the result line, the merge pre-check
  and `nexus close` read the same numbers as before.
- **A `--resolve` run keeps them.** On a pull request the verdict's judgments block records the
  unconfirmed state with where the stage looked, so `analyze --pr <N> --resolve` lists each one
  again in the review it publishes. Verdicts written before this release, whose criteria say
  "unverifiable", are still read. A verdict that carries an unconfirmed item needs this release's
  `nexus` to be read.

## 0.104.0

- **Every stage's completion report opens with what waits on you.** The report a stage prints at
  the end of its run now has three headings in this order: Blocked on me, Changed, Found. This
  covers `setup`, `discover`, `epic`, `decision-record`, `analyze`, `distill`, `/nxs.fix` and
  `/nxs.intake`. When nothing waits on you, Blocked on me still appears, as one line that names the
  next stage to run. Each stage's existing report content keeps its place: the `epic`
  implementation sequence is under Changed, and the `distill` counts are under Found. The layout is
  stated once, in the shared `nxs-run-discipline` skill. `close` is unchanged and still shows the
  close command's output as it is, and the council's recommendation keeps its format.
- **`analyze` uses the same layout in the terminal and in its pull-request review.** Each open
  critical or high item is listed by its ID under Blocked on me, with its full line under Found.
  Medium and low findings are still listed under Found. The machine blocks, the open counts and the
  fixed result line are unchanged, and a local run's result line is still its last line.
- **`/nxs.fix` and `/nxs.intake` say what they did not write.** Their closing self-check is now a
  line under Changed: nothing else was written, no issue, no comment, no branch, no pull request and
  no commit.

## 0.103.0

- **The PM agent gives a short justification instead of showing its reasoning.** This is the
  agent `/nxs.discover` and `/nxs.council` call for the product view. Each recommendation is
  justified in at most three sentences. The quick council response heads its
  points "Why", one sentence each, and the agent writes an analysis you can act on without a
  meeting. A request to show its work could be declined as a request to reproduce internal
  reasoning; this one cannot.
- **The PM agent and `/nxs.council` no longer run a self-check before replying.** The PM agent's
  reply now states its confidence, what it does not know, the assumption it challenged and
  concrete next steps. The council's next steps each name an owner. The council's report and the
  agents' output formats are otherwise unchanged.
- **No component asks a model to think carefully, think step by step, show its work or explain its
  reasoning.** A new check over every component holds this.

## 0.102.0

- **Every stage says at its start what "done" means and where it stops for you.** The opening of
  each stage command now names its finish line and the gates at which it waits for the lead, such
  as the right-size gate and the approval digest in `/nxs.epic`. `/nxs.close` names its finish line
  only: it still runs `nexus close` and shows its output unchanged.
- **Stages keep going between gates.** Every stage command except `/nxs.close` loads one shared
  rule, the new `nxs-run-discipline` skill. Between gates a stage no longer stops to summarize, to
  offer to continue, or to list choices that block nothing; a status note comes with its next
  action. It stops only at a gate, at its finish line, at a step it cannot finish without you, where
  it names what it needs, or before deleting data the run did not create, force-pushing or rewriting
  history when nothing approved that already. Every existing gate stops where it did, with the same
  choices, and permission prompts and unattended runs are unchanged. `/nxs.analyze` and
  `/nxs.council` gain the `Skill` tool to load it.
- **The setup interview's closing question is a named review gate.** "Want me to adjust any
  section?" now stops the interview until you answer, and the product context is written only
  after you approve it.
- **The distill size check counts the shared rule.** Its recorded ceiling rises from 53,024 to
  66,000 authored bytes, and the measurement now includes the full body of every shared skill an
  ordinary distill run loads.

## 0.101.1

- **Re-splitting a stub under an initiative keeps what a repeat needs.** When a promoted stub
  proves larger than one epic and its successors are filed under the stub's initiative,
  `/nxs.epic` now keeps the filer's ledger and the run folder until every successor is confirmed
  as one of the initiative's children. Before, both were deleted as soon as the batch reported
  complete, so repeating the filing to attach a missing successor filed every successor again.

## 0.101.0

- **Stubs of an accepted objective are filed under its initiative.** On the initiative choice in
  `/nxs.epic`, every stub is a child of the initiative the run filed. The run reads the
  initiative's children back afterwards. If a stub is missing, it reports the run incomplete and
  keeps its folder, and re-running the same command attaches the stub without filing anything twice.
- **A stub may sit under an initiative, and under nothing else.** `nexus create-story` used to refuse
  any stub that named a parent. It now reads what the parent is filed as, and files the batch only
  when every such parent is declared an initiative. An epic, a story, a decision record, an unmarked
  issue or a number that does not resolve refuses the whole batch before anything is created. A
  batch in which no stub names a parent makes no extra call. A repeated `nexus create-story` now
  retries the parent link of every issue it already filed.
- **Every stage refuses an initiative as its epic.** `nexus epic-resolve`, and so `/nxs.epic --from`,
  `/nxs.decision-record`, `/nxs.analyze` and `nexus close`, stop on an issue declared an initiative
  and name it as one. Initiatives filed by hand under the `initiative` label are refused too. An
  epic that has an initiative above it resolves and closes as before.
- **Planning and re-splitting a stub under an initiative.** `/nxs.epic <issue-number>` plans such a
  stub by the same steps, and the epic stays under the initiative. When the stub proves larger than
  one epic, its successors are filed under the same initiative and no new objective is proposed.

## 0.100.0

- **An accepted objective in `/nxs.epic` files an initiative.** On the initiative choice the run
  files one parent issue before the stubs. It carries the repository's initiative marker and
  nothing else, and has no parent. Its body states the objective and one ordered list: each stub
  in execution order, with how much of the objective is reached once it is implemented. It holds
  no table. Once the stubs exist, the run writes their issue numbers into that list. Repeating an
  interrupted run files no second initiative.
- **The initiative is a declared issue kind.** Two settings name its marker: `initiative-label`,
  which defaults to `initiative`, and `initiative-type`, which has no default. In a repository
  that classifies by issue type and declares no `initiative-type`, the `/nxs.epic` gate offers
  only the flat filing and names the missing setting. Attaching the stubs under the initiative
  arrives in the next release.

## 0.99.0

- **`/nxs.epic` asks whether a decomposition serves one objective.** When an oversized scope splits
  into two or more goals, the right-size gate offers the stub filing in two versions: under one
  initiative, or flat. Neither is marked as recommended. The gate shows the proposed objective, the
  order the stubs are meant to run in, and against each stub how much of the objective is reached,
  and repeats them in the choice itself. The objective is always proposed on this path, and the
  lead's decline is the only filter. In discovery mode the objective is the discovery's destination,
  in its own words. Declining files exactly what the gate filed before. A one-goal split, the
  deferral stub, the stubs `nexus close` files and the intake lane's follow-ups propose nothing.
  The option labels changed: `split` is now `split-initiative` / `split-flat`, and `stubs` is now
  `stubs-initiative` / `stubs-flat`. Filing the initiative itself arrives in the next release;
  until then both versions file the stubs flat.

## 0.98.0

- **Close takes the epic.** `nexus close --epic <N>`, or a bare `nexus close <N>`, closes epic
  `<N>` in the issues repository the checkout resolves to. Close reads no single pull request: its
  gate and its close record come from the epic's stories and the pull requests that claim them, in
  whichever repository each merged. From the hub, an epic whose pull requests merged in a member
  repository no longer needs one of them named. A typed number that is not filed as an epic, by
  its label or issue type, stops close before it writes anything; a re-run that finishes a close
  whose comment stamps that epic skips the check. Stops and re-run hints name
  `nexus close --epic <N>`, and the report lists every merged pull request the close covers.
- **Close's `--pr` is a shortcut that accepts any pull-request reference.** `nexus close --pr`
  takes a number, `owner/repo#N` or a pull-request URL, finds the epic from that pull request, then
  runs as `--epic` does. A qualified reference is read in the repository it names, on the
  checkout's forge for `owner/repo#N` and on the URL's own host for a URL, so a member pull request
  no longer fails to parse. A URL on a host other than github.com stops close, writing nothing,
  when the configured `epic-repo` states no host: close cannot tell that gh reads the issues there,
  so the remedy is to state the host in `epic-repo`. A pull-request URL on another host than the
  one `epic-repo` states stops close too, naming `--epic` as the way through. An issues repository
  that is the checkout's own, on an Enterprise host, is read on that host without configuring it. A pull request that has not merged still stops
  close early. Scripts
  that call `nexus close --pr <N>` keep working. Asked what an epic has shipped, analyze now points
  at `nexus close --epic <epic>`.
- **An entry path no longer stands in for the epic (breaking).** An `epic.md` path given to close
  must link the same epic the `--epic` number or the pull request names. A pull request that names
  no single epic now stops with `nexus close --epic <N>` as the remedy, where `--pr <N> <epic.md>`
  used to close the epic the path linked. Name the epic with `--epic` instead.
- **Close names what was wrong with its arguments.** A value that does not parse gets its own
  message saying what close expected and what it got, and missing arguments print the usage. Close
  no longer answers a typing mistake with "close runs only against a merged pull request".
  Two different epics or pull requests given at once are refused; the same one named twice is one.
- **A re-run resumes only from the epic's own close comment.** Close and `--recover` resume from the
  newest trusted close comment whose machine block stamps this epic. A marker in a quote or a code
  block, or with prose after it on its line, is an example, not a close comment, and is passed over. A newer one that does not read,
  names no epic, or names this epic in another issues repository stops them and says how to fix it,
  instead of being resumed from or closed over again. `/nxs.close` relays all three forms
  unchanged, and its refusal without arguments names `nexus close --epic <N>`.
- **`nexus record-digest --repo` takes the issues repository in any written form.** A
  host-qualified `host/owner/repo`, a URL or an SSH remote is read on its host by its owner/repo
  path, so distill's hash check works on the `issues_repo:` a close stamps from such an `epic-repo`.
  Analyze's receipts match that repository in whichever of those forms either side names it, and a
  github.com SSH alias such as `git@github.com-work:` reads as github.com on both sides, so close no
  longer rejects every receipt when `epic-repo` is written that way.
- **Analyze reads the epic where close reads it.** `nexus epic-verdicts pr-target` and `completion`
  read the epic, its stories and their pull requests in the configured `epic-repo`, on the host its
  written form states, instead of in the checkout's own repository. Analyze addressed by epic
  number, and its check of whether a pull request completes its epic, now agree with close when the
  epics are filed in another repository or on an Enterprise host.

## 0.97.0

- **The conformance gate flags code that breaks an invariant on a listed concept page.** Analyze
  now reads the numbered invariants on the pages in the epic's reading list, as those pages stood
  at the base the change is diffed from, so a pull request that edits a page cannot change what it
  is checked against. It skips any invariant the record's stated concept-store changes quote and
  judges the rest against the code. Code that breaks one is listed as a departure that names the
  page and the invariant number, at severity high, and it blocks close until an engineer answers it
  like any other departure: accepted, left open, kept across re-runs and reported as no longer
  found. The review gains one line stating how many concept invariants were checked, or that none
  were checked because the epic lists no concept pages, and naming any listed page it could not
  find. If the store cannot be read at the base while the epic lists pages, the run stops and
  publishes nothing. This works with no record too. The verdict adds no new field or result kind,
  so an earlier release's close and merge pre-check read it normally. New verb: `nexus
  concept-invariants`.

## 0.96.0

- **A design that contradicts a concept page says so at approval.** `/nxs.decision-record` now
  states every change the design makes to a listed page as one line: the page, the page's current
  statement quoted exactly, the replacing statement and the decision that causes it. A design that
  changes no listed page says "No concept-store change." The cited decision must state, as its
  trade-off, the recorded reasoning the change reverses, so the reversal appears in the approval
  brief with the other trade-offs. Before filing, `nexus record-concept-check` confirms that each
  quoted statement appears on its page (whitespace normalised), that each change cites a decision
  of the record, and that the decision's trade-off is not `none`. A mismatch stops the run and
  names the line, and nothing is filed. A record with no Concept-store changes section, such as
  one approved before this release, is not checked.

## 0.95.0

- **The record stage designs against the epic's reading list.** `/nxs.decision-record` runs
  `nexus reading-list --check` on the resolved epic and gives the architect the full text of every
  listed page that exists and is active: summary, behaviour, invariants and decision log, whole.
  A listed page that is missing or inactive is named in the run's output and in the record, and the
  run continues without it. An epic with no list reads as an empty one. Concept-store changes is now
  present in every new-format record at every size, and opens with one plain sentence naming the
  pages the architect read, or saying that none were read. A guarantee that keeps an invariant on a
  listed page names that page and the invariant's number inside its sentence, before its closing
  decision citation. The tier rule that exempted Concept-store changes is gone; seeded template
  copies keep working without reseeding because the presence rule lives in the stage.

## 0.94.0

- **The epic stage proposes a reading list of concept pages.** After drafting, `/nxs.epic` runs
  `nexus reading-list`, which matches the lead's input, the drafted title and the Description
  against the titles and aliases of active concept pages as whole phrases, then adds the pages
  those matches name, one step away and no further. The list holds at most seven pages: pages the
  input names come first, then neighbours named by more matches. No model picks the pages, so the
  same input over the same store gives the same list, and a promoted backlog stub gets one too.
  The approval digest shows the list as the last group of its numbered checklist, each proposed
  page ticked with the reason it was proposed and each page beyond the cap unticked. The same typed
  selection flips pages and stories; a selection that leaves more than seven pages ticked is
  refused. The approved list is filed in the epic issue's existing hidden metadata and comes back
  unchanged when a later stage rebuilds the epic. Only page names travel on the issue.

## 0.93.1

- **The unattended implement run stops on an answer edited into an existing comment.** After each
  fix round, the run checks whether the round answered an item on the pull request, because it posts
  as the lead and only the lead may accept, waive or approve. The check used to compare which
  comments held answer lines, so an answer added by editing a comment that already held one went
  unnoticed. It now compares the answer lines themselves. A round that adds or changes an answer
  line, in a new comment or an edited one, stops the run before the push and names the comment. A
  round that edits only other text, or only removes an answer line, carries on. `nexus pr-answers`
  gains `--lines`, which prints one row per answer line.
- **Analyze keeps its departure and finding IDs in any checkout.** Analyze read the ID registry
  from the checkout's default repository instead of the pull request's. In a checkout whose default
  repository is another one, it found no earlier verdict and restarted numbering at DV1 and F1, so
  an answer written against an old ID stopped applying. It now reads the pull request's own
  repository, like every other verdict and answer read.

## 0.93.0

- **Close and analyze count a story closed by a commit of a merged pull request as shipped by
  it.** A pull request that carries its `Closes #<n>` lines in its commits, one per story, gets no
  closing link on GitHub, because GitHub reads closing words only from the pull request body. The
  story still closes from the commit when it merges. Close used to report such a story as
  unshipped, with "no pull request claims it", unless the pull request body also named the story
  with a scope word. Close now reads the commit that closed the story and counts the merged pull
  requests that hold it, so the one-commit-per-story pull request closes with no body edit and no
  waiver. An open or unmerged pull request that also holds that commit still counts for nothing.
  Analyze reads the same way when it decides whether a pull request completes its epic.

## 0.92.0

- **Close no longer asks anything (breaking).** Close is now a plain command, `nexus close`. It
  runs no model, has no checkpoint and asks no question. Everything close used to ask must be on
  the pull request before close runs. Answer a departure or a blocking finding in a comment on the
  pull request, then run `/nxs.analyze --pr <N> --resolve` so the verdict records the answer; close
  reads answers only from the verdict. Post a revised-record or landed-change waiver on the pull
  request in its fixed form. When something is missing, close stops before writing anything, prints
  the reason, the item and the remedy, and exits with an error. Fix it and run close again.
- **The direct command is `nexus close`; `/nxs.close` relays to it, and the close-epic script calls
  it.** `/nxs.close --pr <N>` now runs `nexus close` with the same arguments, shows its output
  unchanged, and ends with one line telling you to call `nexus close` directly next time. It does
  not interpret, retry or fix a stop. Without `--pr` it refuses as before. Its recovery section now
  names `nexus close --recover <epic>`, the command that replaces the hand-run re-stamp steps. The
  close-epic script calls `nexus close` directly too, under Claude and Codex alike, so it runs from
  merge to distill with nobody at the terminal. When close stops, the script prints close's reason
  and remedy again and starts no distill. When close succeeds, the script still checks the hand-off
  note against GitHub and git before it starts distill. Extra harness arguments now go to distill
  only.
- **What `nexus close --pr <N>` checks.** It closes the epic of a merged pull request. Every gate
  runs before it creates anything: the checkout is a single repository or a hub, the pull request
  merged, the pull request names one epic (otherwise it names passing the epic's entry path), every
  sub-issue is closed, and every story is current. A revised record or a file that did not land as
  reviewed passes only with a trusted waiver comment already on the pull request. Each merged pull
  request's verdict must have no open critical or high item and must carry its judgments. Each
  failing gate prints one stop naming the reason, the item and the remedy, and exits with an error;
  a waiver stop prints the exact comment to post. When every gate passes, it reuses the distill
  branch an earlier run cut for the epic, local or pushed, or cuts one from the trunk, and finds or
  creates the epic's queue entry.
- **`nexus close` writes the close record from the pull requests' verdicts.** After its gates pass,
  it writes the close record into the epic's queue entry and commits it on the distill branch. It
  reads only each merged pull request's verdict, the decision record's body and the issue graph:
  no diff, no decision stub, no engineer note and no story-issue comment, and it asks nothing. Key
  Decisions lists every decision of the record whose hash it stamps, in record order, then each
  decision stub a verdict confirmed, once. Deviation Rationale has one entry per accepted departure
  per pull request, in merge order, naming what it departs from, the pull request and the
  departure's ID, the reason, and who accepted it. A pull request that changed no files keeps its
  merge-order place. A waived critical or high finding is listed with who waived it. Close reads the
  epic, its stories and its record from the configured issues repository, also when `epic-repo`
  names one other than the checkout's.
  `analyze:` reads `ran <date> @ <head>` from the most recently merged pull request's verdict, as
  before. Text copied from an answer, a stub or a proposal can no longer add a close-record marker
  or a fenced block.
- **The record amendment comes from the verdicts' superseding marks.** When a verdict marks an
  accepted departure as superseding a record decision, `nexus close` posts one amendment comment on
  the decision record, naming each superseded decision, what shipped instead and why. A re-run
  finds that comment and does not post a second. No mark, no comment. A failed post is reported
  and does not stop the close: close prints the amendment's exact text and the record issue to post
  it on by hand, and a later re-run of `nexus close` posts it if it is still missing.
- **`nexus close` files the approved scope, posts the close comment, closes the epic and hands
  off.** Each deferred-scope proposal a trusted person approved on a merged pull request is filed
  once as an unplanned epic stub, with the repository's epic classification and unplanned label
  and no parent. The stub carries the goal as its title, the feature path, where it came from (the
  epic, the pull request, the proposal and who approved it) and a hidden key. It has no estimate
  and no ordering; planning sizes it. A proposal nobody approved is never filed. The close record
  names each stub's number. Then close writes the story markers, commits and pushes the distill
  branch, posts the record amendment and the close comment, closes the epic issue and, with
  `--handoff <path>`, writes the hand-off note in its usual three lines, only when every step
  succeeded. Before each write it looks for what an earlier run did: a stub is found by its key
  among the issues that mention the epic, even after it was promoted, so a plain re-run finishes a
  partial close with no second stub, amendment, close comment or distill branch. Once the close
  comment is on the epic, a re-run only closes the issue, writes the note and reports; when no
  earlier distill branch is found, it stops before creating one. A failed
  push stops close before anything is posted, with the epic open. A failed close comment stops
  close with the epic open, and the stop names re-running `nexus close` to post it.
- **`nexus close --recover <epic>` re-stamps a closed epic whose decision record was revised.**
  Distill refuses an entry whose record changed after close. Recovery fixes that without a model.
  It stops, before writing anything, while the revised record is not approved, and names approving
  it. For each merged pull request it needs one of two things: a verdict judged against the
  current revision, or a trusted revised-record waiver on the pull request accepting it. A pull
  request with neither stops recovery, and the stop names both remedies, with the exact waiver to
  post. Key Decisions then takes the record's decisions from the new body. A re-judged pull
  request's departures are rebuilt from its verdict; a waived one's are kept. Recovery re-stamps
  `record_hash` and `analyze:`, commits and pushes the entry on its distill branch, and posts a
  fresh close comment, so distill's recovery from the epic issue finds the new hash. It changes
  nothing else in the entry, files no stub and posts no amendment. When no entry is left, it posts
  only the fresh comment and names `/nxs.distill --recover <epic>`.
- **A story that shipped inside another story's pull request is waived by a comment on its own
  issue (breaking).** Close no longer offers this waiver. Post the waiver comment on the story's
  issue before close runs, as someone who can speak for the issues repository; when it is missing,
  `nexus close` stops and prints the exact comment. Close then writes the story's marker before its
  close comment, and Waived Stories names the story and the date of the waiver comment. A story
  that already carries the marker passes as before.
- **Promoting an epic stub keeps the key close filed it under.** `/nxs.epic`'s promotion rewrites
  the stub's body; it now carries over the stub's hidden key, so a later close run still recognises
  the stub and does not file it again. A promotion whose stub body cannot be read is refused
  before any write, rather than dropping the key. `nexus create-story` takes `--issues-repo <owner/repo>` to
  file into a repository other than the configured story repository.
- **An epic in flight whose verdicts were published before analyze recorded its judgments needs
  one full analyze run per merged pull request (breaking).** Those verdicts carry no judgments, so
  `nexus close` stops on each such pull request and names `/nxs.analyze --pr <N>`. Run it on
  every merged pull request of the epic, then close.
- **A customised close-record template is ignored (breaking).** The close record's shape is now
  fixed: `nexus close` renders it, and `/nxs.close` relays to `nexus close`. A close-record
  template your project tuned is ignored with no warning when close runs. Seeding no longer places
  that template, and a copy already in your repository is left as it is. The close record and the
  close comment `nexus close` writes have no Process Lesson section and no lesson pointer.
- **No lesson is written (breaking).** Nothing read the process lesson, so no close writes one any
  more: neither `nexus close` nor `/nxs.close` writes a lesson file, and neither the close record
  nor the close comment points at one. Setup no longer creates the lessons folder or its README,
  and its summary no longer lists them. A discovery closed with no build still writes its note
  there, and now creates the folder when it is missing. Lesson files already in your repository
  stay as they are.

## 0.91.0

- **Analyze names every departure from the decision record.** `/nxs.analyze` now lists each place
  the code departs from the approved record — or from the epic's description when it has none —
  and names what it departs from: a decision or guarantee by its ID, an old-format decision by its
  title, or a named section. A decision stub that explains a departure is shown beside it but
  answers nothing. A departure where the code does the opposite of a record decision is marked as
  superseding it, with what the code does instead. Code that matches the record lists none.
- **An unanswered departure blocks (breaking).** It counts as a critical finding when it breaks a
  guarantee or an invariant and a high one otherwise, so the review requests changes and the merge
  pre-check and close stop on it. A broken guarantee is now reported once, as a departure, and no
  longer also as a separate finding; the report's "Guarantee violations" line is gone.
- **Each departure on a pull request has an ID that later runs keep.** On `/nxs.analyze --pr`, the
  new `nexus verdict-items` numbers departures `DV1`, `DV2`, ... against the pull request's newest
  verdict: a departure found again keeps its ID, a new one takes the next unused number, and one no
  longer found stays listed with its answer. The verdict carries them in a second machine block
  after the verdict block, whose keys are unchanged.
- **The publish check refuses a verdict without its departures (breaking).** `nexus verdict-check`
  refuses a drafted verdict with no judgments block, with one it cannot read, or whose severity
  counts leave out an unanswered departure. A verdict published before this release still reads.
- **Analyze judges the whole epic on the pull request that completes it.** `/nxs.analyze --pr`
  now asks, through the same read of each story's pull requests that close gates on, whether the
  pull request completes its epic: it covers every live story, or every other live story has
  merged with no open pull request. Only then does it judge the success metrics and the guarantees
  that span stories, over this change plus what each merged sibling landed. Each metric is met,
  not moved (a high finding), or unverifiable, naming what would decide it. A broken cross-story
  guarantee is a departure. A pull request that leaves another story unshipped judges no metric.
- **A completing pull request behind its siblings gets a blocking finding (breaking).** When the
  head does not contain a merged sibling's change — or another member's checkout trunk does not —
  the verdict carries a high "epic-level check not run" finding that names bringing the branch up
  to date, or fetching the member checkout. A failed read of the epic's pull requests now stops
  every `/nxs.analyze --pr` run and publishes nothing.
- **Analyze no longer combines an epic's verdicts (breaking).** Aggregate mode is gone, and so is
  `nexus epic-verdicts combined`, which now reports its removal. `/nxs.analyze <epic>` reads the
  epic's pull requests first: once any story has merged, it combines nothing and names
  `/nxs.analyze --pr` on the open pull request that completes the epic, or on the most recently
  merged one when every story has merged. `nexus epic-verdicts pr-target --epic <N>` prints that
  answer on its own.
- **An engineer answers a departure or a finding on the pull request.** A comment line of the
  form `DV2 — accepted: <reason>` accepts a departure, and `F1 — waived: <reason>` waives a
  critical or high finding; one comment may hold several. On the next `/nxs.analyze --pr` run,
  `nexus verdict-items` reads them through the same reader close reads waivers with, applies the
  newest answer per ID from an author who can speak for the repository, and the verdict lists each
  answered item with who answered and a link. An answer from anyone else, with an unknown ID, a verb
  that does not fit the item, no reason, or a waiver of a medium or low finding applies nothing and
  is named in the verdict. A decision stub still answers nothing.
- **Every finding on a pull request has an ID too.** Findings are numbered `F1`, `F2`, ... against
  the pull request's newest verdict, the way departures are, so a waiver survives a re-run.
- **The severity counts cover only open items (breaking).** The verdict's critical, high, medium and
  low counts now leave out an accepted departure and a waived finding, so the review approves, and
  the merge pre-check and close stop blocking, once every blocking item is answered. They read the
  verdict exactly as before. `nexus verdict-check` now refuses counts that differ from the open
  items, in either direction, as `counts-not-open`; that replaces `departures-uncounted`.
- **Close no longer offers to override blocking findings (breaking).** A receipt with open critical
  or high items stops `/nxs.close` with no "Override and close" choice. It names answering each item
  on the pull request, then running `/nxs.analyze --pr <N>` again to record the answers.
- **An unattended implement run stops if it posts an answer.** The implement script and its Codex
  entry point tell each fix round never to answer, and after each round list the pull request's
  answer comments with the new `nexus pr-answers`; a new one stops the run and names its link. The
  scripts now need `nexus` on the PATH.
- **Recording answers is a short run.** `/nxs.analyze --pr <N> --resolve` records the answers on a
  pull request without judging it all again; the new `nexus verdict-scope` decides what it may skip.
  When the head has not moved, it reads no code: it copies the answers in and publishes a complete
  new verdict. When the head moved, it judges again only the answered departures (including those
  answered in a comment since the last verdict) and what the changed files affect, and carries every other result forward. A file counts as changed only when
  the pull request's own change to it differs, so merging trunk into the branch or rebasing it
  changes nothing by itself. A file no result was judged on is checked for new departures and
  against every guarantee.
- **It judges everything again when it cannot tell what changed, and says why.** A revised decision
  record, a changed story set, a change in whether the pull request completes its epic, or an
  earlier verdict that recorded no file lists or whose head cannot be read makes the run a full
  one, naming the reason. With no earlier verdict, or only one published before this release, it
  stops and names a full `/nxs.analyze --pr <N>` run. Close now names `--resolve` as the run that
  records answers.
- **Every verdict records what each result was judged on.** A full run on a pull request now records
  each criterion, guarantee and success-metric result with the files it read, so a later
  `--resolve` run can tell what a change affects. A verdict without them still reads; the next
  `--resolve` run on it is a full one.
- **A pull request's verdict carries what close writes into its record.** Its judgments block now
  holds the key decisions: every decision of the record by its ID (by title in an old-format
  record), tied to the record digest the verdict stamps, and each decision stub the code confirms,
  with its choice, reason and refuted alternative. A stub the code contradicts is not a key
  decision. `nexus verdict-items` builds the record's half from the record itself, through the new
  `--record-body` and `--record-hash`; a record in neither format is carried whole.
- **Analyze proposes deferred scope, and approving it clears the item it settles.** A criterion of a
  covered story left unmet or partial, or record scope no delivered story covers, can be proposed
  for deferral with a `DS` ID tied to its finding or departure. A `DS1 — approved` line from an
  author who can speak for the repository marks it for filing by close, names the approver, and
  stops that item blocking. Accepting or waiving the item without approving files nothing, and the
  verdict says so. Scope another story of the epic will deliver is never proposed.
- **The publish check guards the new content (breaking).** `nexus verdict-check` now refuses a
  verdict with no key decisions or ones tied to another record digest, a proposal for a story the
  verdict does not cover, and a body that repeats a verdict marker, as copied answer text could.
  Answer text inside the judgments block can no longer change how either block reads. A verdict
  over the platform's 65,536-character limit has its results' file lists dropped and says so; a
  departure's or a finding's file list is never dropped, so they keep their IDs and answers on the
  next run; the check
  writes those bytes back to publish; one still too large is not published, and the check names
  its size. A verdict published before this release still reads, as having no judgments.
- **A pull request no longer shows its verdict's judgments.** The judgments block is now compressed
  and encoded inside an HTML comment behind the same marker, so the rendered comment shows the
  summary and the verdict block only. The judgments of an epic the size of #829's, every file list
  kept, now publish well under 20,000 characters. Every reader still reads verdicts published in
  the earlier, visible form. `nexus verdict-judgments --pr <N> --repo <repo>` (or `--body <path>`)
  prints a verdict's judgments as readable JSON.
- **Analyze without a pull request reports in the terminal only (breaking).** `/nxs.analyze` run
  without `--pr` no longer writes `analyze-receipt.md`, in `.nexus/tmp/` or in an old-contract
  committed entry; it writes no file at all. Its report now ends with one fixed line, `Analyze
  result: critical=<C> high=<H> medium=<M> low=<L> head=<full HEAD>`, giving the open counts and
  the commit it read. A run that stops before judging prints no such line. `nexus epic-verdicts
  derive` prints its receipt and no longer writes one beside the epic.
- **Close never reads a local analysis file.** `/nxs.close` reads the analysis only from the
  verdict on the pull request, and behaves the same when a file an older release wrote is still
  beside the epic. The fix lane, the intake lane and the issue-reference rules no longer name one.
- **The implement scripts work from analyze's terminal report.** The headless implement script and
  its Codex entry point capture each local analyze run's final report in their own scratch space,
  which no stage reads, and read the result line from it; each fix round works from that report. A
  run that printed no result line stops the script and names the report.

## 0.90.1

- **The merge pre-check names blocking findings even when the head has moved.** When the one-command
  close script refuses to merge because a pull request's head moved past its analyze receipt, and
  that receipt also reported critical or high findings, the refusal now names those findings too.
  Before, it named only the moved head. The merge is refused exactly as before.

## 0.90.0

- **Close names an untrusted waiver comment even when a trusted one clears the stop.** When
  `/nxs.close --pr` applies a lead's waiver on a pull request, it now also names every waiver
  comment on that pull request from an author who cannot speak for the repository, or that it
  could not read. Before, those comments went unmentioned once a trusted waiver applied.
- **Close refuses a record waiver that names another repository's issue.** A `record-revised`
  waiver whose `record:` names the right issue number in a different repository now clears nothing,
  and close names it. A bare `#<n>` reference still names the epic's own decision record.

## 0.89.0

- **Close takes one run, and starts no analyze run (breaking).** The one-command close script no
  longer runs `/nxs.analyze --pr` after the merge, no longer checks coverage, and no longer
  requires a shipped record on the epic issue before it starts `/nxs.close`. It goes from the
  merge pre-check straight to close. A lead must run `/nxs.analyze --pr` on each pull request
  before it merges; close's own evidence gate then decides whether that analysis still holds.
- **Analyze no longer writes a shipped record (breaking).** `/nxs.analyze --pr` on a merged pull
  request now publishes its receipt on the pull request and writes nothing on the epic issue. A
  lead who ran analyze after the merge to record what shipped no longer needs to.
- **Close no longer requires a shipped record.** `/nxs.close --pr` no longer stops on a story with
  no record on the epic issue. It derives that story's range itself. An epic in flight whose
  stories already carry records closes as before: close still uses the range each record stamped,
  and still stops if the platform no longer reports the merge commit a record saw.
- **Analyze no longer reports what an epic has shipped (breaking).** Asked what an epic has
  shipped, `/nxs.analyze` now points to `/nxs.close`, which reports each story as current, stale,
  never reviewed, unshipped, unknown or excluded. A lead who checked coverage through analyze uses
  close's evidence gate instead. The retired commands say what replaced them when called.

## 0.88.0

- **Close stops on a story whose evidence is stale (breaking).** `/nxs.close --pr` now stops,
  before it mines anything, on a story whose receipt no longer holds for what merged. It names
  the story, the pull request and each reason, and a story stale for several reasons gets every
  one in a single report. A lead must clear each one with the remedy it names before close will
  go on. There are three reasons:
    - a reviewed file did not land as it was reviewed;
    - the head that merged is not the head analysis reviewed;
    - the decision record was revised after the receipt was written. This names every story that
      receipt covers.
- **Each stale stop names the remedy that can clear it.** A moved head names `/nxs.analyze --pr`
  on that pull request. A revised record names that run, or a waiver comment a trusted lead posts
  on that pull request. A file that did not land as reviewed names only that waiver, never an
  analyze run, because re-analyzing the same head cannot change what landed.
- **"Unknown" now means only that close could not read something.** When close cannot read a
  receipt, the decision record's current revision, or the landed-file check, it reports the story
  as unknown, names what it could not read, and stops. It never guesses a state from a failed read.
  A story's text is still never a reason.
- **Close reads waivers from the pull request and no longer asks for them (breaking).** A lead who
  accepts a revised record or a file that did not land as reviewed now posts a waiver comment on
  that pull request, in the fixed form `/nxs.close` documents, before running close. Close reads
  it and goes on, and never asks. Its checkpoint no longer offers "Proceed against the revised
  record". A lead who used to answer that question must post the waiver comment instead. The
  override for open critical or high findings stays at the checkpoint, as before.
- **A waiver covers only what it names.** A waiver clears one reason, on the pull request it is
  posted on. A waiver for a landed change must name every changed file, or close still stops and
  names the files it leaves out. A waiver for a revised record names the revision it accepts, so a
  later revision stops close again. A waiver from someone who cannot speak for the repository is
  named and clears nothing. A moved head can never be waived. If close cannot read the comments, it
  reports the story as unknown and stops.
- **Close states every waiver it applied.** The close record and the close comment on the epic
  list each waiver with its author, a link to the comment, and the files or the record revision
  it accepted.

## 0.87.0

- **Editing a story after analysis no longer flags it at close.** `/nxs.close --pr` no longer
  reports a story as "changed since analysis" because its text changed after its receipt was
  written. It no longer reports a story as "unknown" because its receipt records no story text.
  A wording fix to a story no longer calls for an analyze run per pull request. A revised decision
  record still makes every story stale, as before.
- **Analyze no longer records story text in its receipt.** `/nxs.analyze --pr` no longer takes a
  fingerprint of each story before reading it, and the published receipt no longer carries one.
  The pre-publish check now refuses a drafted receipt that still records story text, and no
  longer fetches the stories it names.
- **Older receipts keep working.** A receipt an earlier release wrote that records story text is
  still read without error by close and by the merge pre-check, and the recorded text changes no
  outcome.

## 0.86.0

- **The one-command close script refuses to merge over a head analysis never saw (breaking).** When
  a lead asks the close-and-distill command to merge an open pull request, its pre-check now
  refuses when the commit the receipt analyzed is not the pull request's current head. The
  refusal names re-running `/nxs.analyze --pr` on that pull request. A lead who pushes even a small
  commit after analysis must re-analyze before the command will merge.
- **The merge pre-check says which of four things it found.** A clean receipt is reported with
  its finding counts before the merge. A pull request with no receipt is reported as "analysis has
  not run", naming `/nxs.analyze --pr` on it. A receipt with critical or high findings is reported
  with its counts, and the merge is refused. A receipt that could not be read, or that carries no
  trusted author, is reported as a read failure, never as "not run". Before, no receipt and
  blocking findings printed the same message.
- **The pre-check reads the receipt and nothing else.** It runs no analysis and reads no shipped
  record. Story text that an older receipt recorded is read without error and changes nothing.
  The command still refuses hub and member checkouts, and still merges only when asked to.

## 0.85.0

- **Close stops on a story nobody reviewed, with no waiver (breaking).** `/nxs.close --pr` now
  checks that a trusted analyze receipt names each story on every merged pull request that claims
  it. A story that no receipt names stops close as "never reviewed" before anything is mined. The
  stop names `/nxs.analyze --pr` on that pull request as the remedy. A pull request with no commits
  that belong to the story needs no receipt of its own when another receipt names the story. The
  "Close without analysis" choice at close's conformance gate is gone, and a missing receipt there
  is now a hard stop too. A lead who used to waive a missing analysis must now run
  `/nxs.analyze --pr` on the named pull request before closing. The revised-record choice and the
  blocking-findings override still work as before.
- **Close stops on a story with unfinished work (breaking).** Close now sees every pull request
  that claims a story, not only the merged ones. A story stops close as "unshipped" when an open
  pull request claims it, even if another one merged, and the stop names that open pull request. A
  story whose only claiming pull requests closed without merging, or that nothing claims and no
  marker excludes, stops the same way. No analyze remedy is named, because analysis cannot finish
  work that has not merged: merge or close the open pull request, then re-run close. A receipt
  close could not read stops its story as "unknown", and a failed read of the claiming pull
  requests still stops close, never reading as "no pull request".
- **Analyze's coverage is unchanged.** `/nxs.analyze` run against an epic still counts merged pull
  requests only. An open or closed-unmerged pull request never counts as shipped there.

## 0.84.0

- **Close checks that each reviewed file landed as it was reviewed.** For every merged pull request
  whose trusted analyze receipt names the head that merged, `/nxs.close --pr` compares what that
  head changed in each file with what the pull request itself landed. A sibling pull request that
  edited the same file, before or after, does not count, and neither do moved lines. A file the
  merge renamed, deleted or landed with a different mode is reported as changed. A pull request
  with no receipt, with no range, or analyzed at another head is reported as not checked, with the
  reason. Close reports a changed file but does not yet stop on it. The close record and the close
  comment's machine block both state each story's result under a new key, added beside the
  existing ones, so `/nxs.distill` reads them as before.
- **Close stops on a pull request that never reached trunk.** When the checkout holds a pull
  request's merge commit but trunk does not reach it, close reports the pull request as not landed
  and stops on its story, with no waiver. This is the stacked pull request merged into its base
  branch. A merge commit the checkout does not hold is still "checkout behind", never "not landed".

## 0.83.0

- **Close derives each story's commit ranges itself.** `/nxs.close --pr` now runs the new
  `nexus epic-verdicts ranges` for every epic, whether it shipped as one pull request or several.
  It reads every merged pull request that claims each story and lists each story's ranges in merge
  order, with no range supplied by the lead. Where a shipped record exists, close uses the range it
  stamped and still stops hard on a merge commit that moved. Otherwise close derives the range in
  the checkout of the repository the pull request merged in. A pull request with no commits that
  belong to the story is listed as "no range", never dropped. The close record and the close
  comment's machine block both carry the range list and a new per-story list; the new key is added
  beside the existing one, so `/nxs.distill` reads the record as before and computes its diff from
  those ranges.
- **Close now needs a checkout of every repository a story merged in.** In a hub, a member with no
  checkout stops close before it writes anything, and the stop names the path the checkout was
  expected at. Close fetches nothing in its place. A checkout that does not hold a pull request's
  merge commit stops close as "checkout behind" and names the fetch to run. A hub lead must hold
  each member checkout, up to date, before closing. The shipped-record gate is unchanged.

## 0.82.0

- **Each analyze receipt records the story text it checked, and close sees when it changed.**
  `/nxs.analyze --pr` takes a fingerprint of each story's issue body when it first reads the
  stories, with the new `nexus story-fingerprints`, and writes one per story into the receipt it
  publishes. The fingerprint is the decision-record digest, so a change only to line endings or
  trailing spaces, or to the title, is not a change. Before publishing, `nexus verdict-check` now
  refuses a receipt whose fingerprints are missing, extra, or differ from the story's current text,
  and the lead runs analyze again. Close's evidence report names a story changed since analysis,
  with the pull request whose receipt is out of date, and names a receipt written before
  fingerprints existed as unknown. The report still blocks nothing, and the shipped record and the
  ledger gate are unchanged.

## 0.81.0

- **A receipt counts only for the stories it names.** Close's evidence report now reports a story
  as having no receipt unless a receipt on a pull request that claims it names that story. A story
  added to the epic after its receipt was written therefore shows as having no receipt. A receipt
  that names no story is listed as covering none, never as covering the whole epic. The report
  still blocks nothing; the ledger gate is unchanged.

## 0.80.0

- **A story's pull requests are read in full, and a failed read stops the run.** Analyze and close
  share one read of the merged pull requests that claim a story. It now reads every page of the
  closing links and the cross-references, so a busy story no longer loses the pull request that
  shipped it. A failed read, on any page, is an error that names the story and the cause, and is
  never reported as "no pull request". `nexus epic-verdicts coverage` then reads every remaining
  story, names every failed one, prints no coverage and exits 1, and the close-epic script stops
  before close.
- **Close gains a per-story evidence report.** `/nxs.close` runs `nexus epic-verdicts evidence`
  after the ledger gate passes and repeats what it prints. If any story's pull requests or
  receipts cannot be read, close stops before mining anything and names the story. The report
  decides nothing else; the ledger gate is unchanged.

## 0.79.0

- **An unattended distill stops at any question instead of draining around it.** Under
  `/nxs.distill --unattended`, a not-merged pull request or an ambiguous provenance repository now
  stops the whole run, the same as a taxonomy forced fit already did. The run opens no pull
  request and names each condition in its stop report. Before, the affected entry was left out and
  the other entries still drained.
- **Every distillation pull request description carries the run summary.** An attended run's
  description now has the same `Run summary` section an unattended one gets: each entry's source
  and deletion, sections changed, validator verdict and page count, skipped and blocked entries,
  and the waiver line. An unattended run's description differs only by its first line.
- **The close-epic script starts close only after analyze actually recorded the pull request.**
  A headless analyze that stops and reports the stop in words still exits cleanly. The script now
  reads the outcome from GitHub instead: the pull request must carry a verdict, and the epic issue
  must carry this pull request's shipped record. Otherwise the script stops before close. Distill
  also starts only when the hand-off note's worktree is registered with git on the note's branch,
  not merely any git checkout at that path.

## 0.78.0

- **One command closes and distills a merged epic pull request.** The close-epic script runs
  `/nxs.analyze --pr` unattended, then `/nxs.close --pr` interactively for its one checkpoint,
  then `/nxs.distill --unattended` in the worktree close left, on claude or codex. The lead never
  changes directory. Distill starts only when close's hand-off note matches GitHub and git: the
  epic issue closed and the distill branch pushed. `--merge` merges an open pull request first,
  but only a non-draft, mergeable one with a clean conformance verdict. `--background` returns once
  close is verified and keeps distill's log and outcome in the checkout's scratch area.
  `/nxs.close` gains `--handoff <path>` for this script; without it, close is unchanged.
  Single-repo checkouts only.

## 0.77.0

- **The distill stage can run with nobody watching.** `/nxs.distill --unattended` skips its
  checkpoint and opens the distillation pull request on its own once drafting finds nothing to ask
  about. Every point that used to ask a question — a not-merged pull request, an ambiguous
  provenance repository, a taxonomy concept that fits no domain — instead excludes the affected
  entry (or, for the taxonomy case, stops the whole run before touching git) and is named in a
  stop report, never guessed or defaulted. A blocked run pushes nothing. The pull request
  description now shows every field the checkpoint would have shown, in both modes. Without the
  flag, `/nxs.distill` is unchanged, including when nobody happens to be watching it run.

## 0.76.0

- **The close stage now refuses at once without a pull request.** Since 0.72 a close run this way
  could never pass its own shipped-record check, and only reported that after resolving the epic
  and writing its local artifacts. It now refuses before touching the epic or any file, and names
  `/nxs.close --pr <N>` as the path that works. `/nxs.close --pr` itself is unchanged.

## 0.75.0

- Decision-record drafting now stops if a seeded approval-first template has the right headings in the wrong order. The record checker blocks a choice repeated in one Approval brief group or listed without a cost sub-bullet, so the checkpoint cannot hide an accepted trade-off behind an ID alone.
- Close and distill now stop with a named diagnostic if the shared section reader fails, instead of continuing with an assumed record baseline. New and old approved records continue through the same reader and hash checks.

## 0.74.1

- **A filed record or epic keeps its nested bullets nested.** When `/nxs.decision-record` or
  `/nxs.epic` removed the provenance labels from a draft before filing, it also shrank every
  indentation to one space. GitHub then showed each sub-bullet, such as a trade-off under its
  choice in a record's Approval brief, as a separate top-level bullet. Indentation now reaches the
  filed issue as drafted. A body filed before this release keeps the flattened list until it is
  edited.

## 0.74.0

- **`/nxs.decision-record` now drafts every new record approval contract first.** The record opens
  with How it works, a short explanation of the design in the epic's and stories' own words. An
  Approval brief follows. It lists what must be resolved before approval, and every decision that
  gives something up, with what it gives up. Then come the Guarantees, grouped by what a reviewer
  checks and each naming the decisions behind it, and the Risks and dependencies. A Concept-store
  changes section appears only when the design changes a concept-page statement. The full reasons
  for each decision, a Terms list for every internal name, and the detailed mechanism move to an
  appendix at the end. Each decision there states its trade-off, the exact old and new wording of
  any epic or story text it changes, the story that delivers it, and the guarantees it supports.
  The old Summary, Chosen Approach, Key Decisions, Constraints & Invariants and Open Clarifications
  sections are gone from new records. How it works has a guideline of about 300 words, and runs
  longer when the design needs it. A small or medium epic's record now always has a How it works
  section, so the shortest records get a little longer.
- **A revision of a record approved in the old format stays in the old format.**
  `/nxs.decision-record --revise` drafts it from the old template, so its approved lines still
  match. Records already filed are not rewritten.
- **The record checkpoint's cut list reads the new sections.** For a new-format draft it lists
  every refuted alternative under its decision, every guarantee the model added, each under its
  group (Existing behaviour to preserve included), and every risk the model added. A decision whose
  alternative is written as `none` adds no line. An old-format revision's list reads the old
  sections and marks approved lines as frozen, as before. A guarantee or a risk with no provenance
  label now blocks at the draft check, so none can drop off the list.
- **Cutting a guarantee or a risk no longer renumbers the rest.** The gap stays, because decisions
  and the Approval brief cite them by ID. The stage passes the cut IDs to the derive step. When a
  surviving line still cites a cut ID, filing stops and names each such line, and the lead fixes it
  by hand. An old-format revision still renumbers its invariants.
- **A field written as `none` in the draft is absent from the filed record.** The draft states
  every field of a decision, `none` where it is empty, and the derive step removes those lines. The
  clean-body assertion fails on any that survives.
- **A record draft that reads as neither format no longer files.** The checkpoint's draft check
  now blocks a record with no Guarantees section and no Constraints & Invariants section, since no
  later stage could read its parts.
- **`/nxs.analyze`, `/nxs.close` and `/nxs.distill` read a new-format record.** Each asks the new
  read-only `nexus record-sections` command for the record's format and parts. `/nxs.analyze`
  checks every guarantee, Existing behaviour to preserve included, reports a broken one as critical
  and names it by its ID in the report and the receipt. `/nxs.close` checks for deviations against
  How it works, the Mechanism and the guarantees, takes each decision's reason and refuted
  alternative from the appendix, and names a deviated decision by its ID. `/nxs.distill` builds
  Decision Log entries from the appendix's decisions and reasons, and rewrites each statement named
  under Concept-store changes as the record gives it, without reporting it as drift. A record
  approved in the old format reads as before, and a record whose headings match neither format is
  read whole, as before. The record hash is computed the same way for both formats, so every
  stamped hash still verifies.
- **The record checkpoint checks each promised epic or story change against the live issue.**
  Before the cut list, `/nxs.decision-record` runs the new read-only `nexus record-amendments`
  command. For each "Epic commitment affected" line it reads the named issue and reports whether
  the exact new wording is there, after normalising whitespace and case only, and what the issue
  says today. A change whose wording is present gets the status `amended (verified <date>)`. A
  change whose wording is absent stays `pending`: the record gains a BLOCKER risk naming the issue,
  the exact wording to apply and what the issue says today, and the change is listed first under
  "Resolve before approval" with the date it was checked. A change applied in different words
  still reads as pending. The lead applies the record's wording on GitHub, or revises the decision
  to the wording used. An issue the command cannot read stops the checkpoint.
- **The record checkpoint blocks a draft whose parts do not point at each other.** After the
  amendment check and before the cut list, `/nxs.decision-record` runs the record checker again,
  and `nexus razor-check --record` now blocks each of these gaps in a new-format draft, naming the
  guarantee or decision and its line. A guarantee that cites no decision and is not under Existing
  behaviour to preserve. In an epic of more than one story, a decision that names no delivering
  story. An epic or story change whose status is not amended. Each of these three is allowed when
  the Approval brief lists its ID under "Resolve before approval". Two more gaps block whatever the
  brief says: a change that does not quote both the exact old and the exact new wording (an
  addition quotes `Old: ""`), and a decision with a trade-off that the brief does not list, or lists
  under both "Resolve before approval" and "Choices with trade-offs". A guarantee or a decision
  written without its `G<n>` or `D<n>` ID also blocks whatever the brief says, since no check could
  match it. An ID counts only as a whole
  word in the right group, so `D31` does not stand for `D3`. The check proves that an ID is listed,
  not that the brief's sentence about it is right. The new `--epic <path>` flag names the resolved
  `epic.md`, whose stories are counted; without it the checker counts the stories in `--source`.
  Old-format drafts get no new checks.
- **`/nxs.decision-record` never edits the text of the epic issue or of a story issue.** It still
  moves the epic's labels as before. A decision that changes what the epic or a story says is
  recorded in the record for the lead to apply.
- **Breaking: a repository seeded before this release must re-seed its decision-record
  template.** Seeding never overwrites a project's copy, so the project's record template is still
  the old one, and `/nxs.decision-record` now stops and says so instead of drafting from it. Move
  that copy aside and run `nexus seed-templates`, which also adds the old-format template a revision
  needs. Carry any local tuning over into the new copy.

## 0.73.2

- **`/nxs.analyze --pr` now records a member's merged pull request on the hub's epic issue.** In a
  multi-repo workspace the shipped-record step looked the pull request up in the hub instead of the
  member it merged in. From a member checkout it stopped with `pr-not-found`; from the analyze
  worktree it stopped with `missing-hub-checkout`. Either way no record was written, so `/nxs.close`
  blocked every story of a hub-plus-member epic on `story-unrecorded`. The step now reads the pull
  request, its merge commit and its range from the member, and posts the record on the epic issue
  in the hub, naming the member as the repository it merged in. Single-repo and hub runs are
  unchanged. An epic stuck on this is unblocked by re-running `/nxs.analyze --pr` over each of its
  merged member pull requests.

## 0.73.1

- **A distillation no longer stops because the epic's record wrote its repository the short way.**
  The shipped ledger stamps a merged pull request's repository as `owner/repo`, and a checkout
  knows itself as `github.com/owner/repo`. The drain compared the two as plain strings, so
  `/nxs.distill` refused every epic closed through the ledger with `unknown-repo: range names repo
  '<owner/repo>' but this checkout's identity is '<host/owner/repo>'` — on the first epic that shipped
  the ledger, on its own distillation. It now compares them the way every other reader of a stamped
  repository does, so both written forms name the same repository and a stamp naming a genuinely
  different repository is still refused.

## 0.73.0

- **When a pull request that implemented a story merges, `/nxs.analyze --pr` now records what it
  shipped on the epic issue.** The record names the pull request, the story it implements, the
  repository it merged in, its merge commit and the commit range it shipped. One record per code
  repository and pull-request number: a re-run replaces that record's body and leaves every other
  record alone, so two leads recording two pull requests minutes apart cannot drop each other's
  work. A run against an open pull request is unchanged — it publishes the engineer's review and
  writes nothing on the epic issue.

  The post-merge run is now part of the loop rather than optional, because the close gate reads
  those records. An epic whose pull requests merged before this release is backfilled by running
  `/nxs.analyze --pr <N>` over each of them once.

- **`/nxs.close` now takes merge state and the close range from the epic's records.** It stops
  asking the platform whether a pull request merged — the question that returned "unmerged" for
  merged work whenever it went to the wrong repository — and stops deriving a range it cannot
  derive without a copy of the repository the code merged in. An epic whose stories merged
  elsewhere now closes with no waiver and no manual override, and each range entry names the
  repository its own record names.

  One live check remains, and it is a hard block rather than a waiver: whether the platform still
  reports the same merge commit for each recorded pull request. A story with no record is also a
  hard block, naming the story.

- **Every merged pull request that shipped part of a story now reaches the close range.** The rule
  in place before kept one pull request per story, so a later fix displaced the feature it was
  fixing and the displaced code never reached the range — quietly, with nothing to notice. A record
  is keyed by the pull request, so the slot a second pull request could evict no longer exists. Two
  pull requests of one story are ordered by the merge time each record stamped, not by number, and
  findings are summed once per record.

- **`/nxs.close` no longer asks you to waive an analysis whose commit moved.** That question was
  never a judgment: the answer could not make the shipped code any different, and the conformance
  record is now written by the run that saw the merge, so the judged code and the shipped code are
  the same code. No state describes the analysed commit as stale, and no waiver is offered for one.
  A decision record revised since the analysis is a real judgment and is unchanged — still
  reported, still taking its own waiver. The one thing left to adjudicate at close is findings.

- **One reader now answers what an epic shipped, and the checks it replaced report their own
  removal.** The branch-name and same-repository search is gone, so no gate resolves a story's pull
  requests by guessing at a branch name or by a link that only ever pointed inside one repository.
  `nexus epic-verdicts merge-gate` and `nexus epic-verdicts currency` no longer exist: invoking
  either prints what replaced it rather than succeeding inertly or failing as an unrecognised
  command. Published reviews stay as the engineer's read surface and are never read to establish
  what shipped.

- **`/nxs.analyze` can now be asked what an epic has shipped.** Run against an epic rather than a
  pull request, it classifies every story as shipped, unrecorded, unshipped or excluded. The
  distinction that matters is between a story with nothing recorded at all — unfinished work — and
  a story whose merged pull request never went through the gate, which one post-merge run fixes.
  The live story set is re-read each run, so a story added to the epic after a record was written
  shows up as unshipped without invalidating the records already there.

## 0.72.0

- **A verdict that names no issues repository is read as belonging to the epic being read, not to
  its code repository.** The previous release made readers compare the repository a verdict's
  story numbers belong to before matching a number, and for a verdict published before the key
  existed it read the code repository the verdict stamps as that answer. In a workspace whose
  issues and code live in different repositories, that is the wrong answer for every pre-existing
  verdict: on a live epic, four of five story verdicts were dropped and the epic-level gate refused
  to run, telling you to re-run the conformance gate on every merged pull request.

  Readers now take the key the verdict states, and nothing else. A verdict that states none is
  accepted by whichever epic's story it was discovered for, because candidate discovery already
  tied that pull request to that story. Only a verdict that *states* a different repository is
  rejected, and it is still named in `rejected` and in the `issues-repo-mismatch` condition, so a
  dropped verdict is never confused with a missing one. Every verdict published since the gate
  started writing the key states it, so the accepted-unstated population only shrinks.
  `/nxs.analyze` and `/nxs.close` say the same.

## 0.71.0

- **A published verdict's story numbers are now matched only against the repository they belong
  to.** A verdict names the stories it covers as bare numbers, and every reader matched them by
  number alone. Where an epic's issues live in one repository and its code in another, an unrelated
  issue that happens to share a number read as your story — which is what happened on a live epic.

  Readers now resolve those numbers against the repository the verdict names, or — when it names
  none — the code repository it stamps. That fallback is what the whole population published before
  this release already relies on, so nothing is rejected for omitting the key: a verdict whose
  issues and code live in one repository reads exactly as it did. What is rejected is a verdict
  whose numbers land in a different repository than the one being read.

  A rejection is never silent. `/nxs.close`'s epic-wide derivation names the dropped pull request
  and the repository its numbers resolve against, so a story reported as carrying no verdict is
  never confused with a story whose verdict was rejected. Reading one pull request's verdict stops
  with a named condition instead, because there is no other candidate to fall back to — re-running
  `/nxs.analyze --pr <N>` on that pull request is what clears it.

## 0.70.0

- **`/nxs.analyze` now names the repository a published verdict's story numbers belong to, and
  cannot publish without it.** A verdict names the stories it covers as bare numbers. Which
  repository those numbers resolve against was stated by a key the stage was told, in prose, to
  omit whenever it equalled the code repository — and nothing checked that it was written when the
  two differed. On a real epic whose issues live in one repository and whose code lives in another,
  the published verdicts named only the code repository, and both numbers they carried also existed
  there as unrelated items. A reader matching by number alone could not tell the difference.

  The key is now written on every publish, whether or not the two repositories match, and the
  omit-when-equal rule is gone: that conditional is what failed. Immediately before publishing —
  on the review path and on the self-authored-comment fallback alike — the stage hands the exact
  body it is about to post to a check that resolves both repositories itself and refuses a body
  naming no issues repository. A refusal stops the publish and names the value the block should
  have carried; the run does not report success. You can call it directly as
  `nexus verdict-check --body <path>`.

  Nothing already published changes. A verdict written before this release names no issues
  repository, legitimately, and readers still resolve its numbers against the code repository it
  stamps. Re-running analyze on a pull request whose verdict cross-matched while this was live is
  your call, and is what corrects it.

## 0.69.0

- **`/nxs.decision-record` can now satisfy the razor check it prescribes.** The stage runs the
  shared razor checker over its own draft and tells you to fix what blocks before going on. That
  checker read every third-level heading as a user story, so it demanded a provenance label on
  every decision a record states — while the razor says outright that a decision carries no label.
  A record with six decisions produced six blocking findings, and the only way to clear them was to
  label something the rule forbids labelling. The check now reads a story as a heading that names
  one, the same definition the ordering check already used, so a record's decisions raise nothing.

  Everything else the checker reports on a record is unchanged: a quotation that is not in the
  run's source text still blocks, and so does every other rule that applies to the draft. The
  `epic` stage is untouched — a story heading and an acceptance criterion still each carry a label,
  and the acceptance-criteria ceiling still applies. A record already approved while this was live
  was approved against a check that never passed; re-running the check over it is your call.

## 0.68.0

- **`/nxs.close` no longer picks a pull request's analyze verdict by hand.** When a pull request
  carried more than one published verdict — analyze re-run after a correction — the gate was told
  in prose to take the newest, and on at least one real close it reported the superseded one's
  severity counts instead. The two blocks differed in one thing: the later omitted the optional
  toolkit-version key, and the more complete-looking block won. The gate now calls a command that
  returns the verdict a pull request carries and reports what it returns. The command applies
  maintainer authorship, the repository stamp, the pull request named, and newest by GitHub's own
  timestamp — a date written inside a block, the number of keys it carries and the prose above it
  decide nothing. The severity counts reported are the ones the machine block carries.

  That command is available to you directly as `nexus pr-verdict --pr <N> --repo <owner/repo>`. It
  prints what the pull request's verdict is, whether it is still current, and the analyzed commit.
  Re-running analyze after a correction now clears the close gate, which is what it was always
  meant to do.

- **`/nxs.distill --recover` picks that verdict the same way.** Rebuilding a lost entry from
  GitHub, the stage used to read the analyze block on the epic's linked pull request by hand, with
  its own copy of the newest-wins rule. It now calls the same command, so a recovered close and a
  live one report the same verdict for the same pull request. A pull request carrying no verdict
  leaves the close comment's verdict standing, as before.

## 0.67.0

- **`/nxs.close` now reads the story verdicts `/nxs.analyze` already published.** An epic that
  ships story by story ends up with one published verdict per story pull request, and the close
  gate derives one epic receipt from them. That derivation dropped every verdict whose stamped
  repository was written with its host — which is the only form analyze writes. An epic whose
  stories had all been judged reported that not one of them carried a verdict, and the gate then
  read conformance as never having run. Both readers of a published verdict now treat the
  host-qualified and the bare spelling of a repository as naming the same repository, so the
  verdicts already sitting on your merged pull requests are read as they stand.

  A verdict stamping a genuinely different repository is still rejected, in either spelling, and a
  stated host that disagrees is still a conflict. Nothing analyze writes has changed, and no
  verdict already published is rewritten, retracted or re-judged.

## 0.66.0

- `/nxs.distill` now reads the instructions for a path only once it has established that the run
  takes that path. The stage resolves the run's shape first — its mode, the workspace shape, each
  entry's recorded kind, and whether the concept store has a domain registry — and then loads only
  the contracts that shape names. The ordinary drain, a single-repo checkout draining epic entries
  with no recovery, no close hand-off and no registry, loads none of them: the recovery procedure,
  the continuation exceptions, the hub rules, the fix and intake rules and the taxonomy gate are no
  longer part of what it reads. The stage's loaded size for that run drops by about a third, and a
  check now holds it under a recorded ceiling with a second check naming any rule that moves back.

  Nothing any path does has changed. Every refusal, gate, diagnostic and ordered step is the same
  one, in the same order, reached from the contract that now states it. A recovery run, a
  continuation hand-off, a hub drain, a fix or intake entry and a store with a registry all behave
  exactly as they did before.

## 0.65.0

- **The decision-record checkpoint now reads exactly like the epic approval gate.** Both gates used
  to ask you to learn two idioms. At the planning gate a number flipped a tick. At the record
  checkpoint a number deleted, off a bare numbered list with no ticks on it. A lead who ran both
  stages in the same week read "type 3" two ways.

  The checkpoint now renders one numbered checklist with **every line already ticked**, numbered as
  one sequence from 1 across refuted alternatives, model-added invariants and model-added risks
  alike. A number flips exactly one line, whatever kind it is, and one typed selection covers the
  whole list. Typing nothing files the record as drafted, with no re-render and no second
  confirmation.

  **The convention itself has not changed** — this gate still removes, and a plain approval still
  files the record minus nothing. What is aligned is how you read the list and what a number does to
  it, not which direction the default points.

- **A line the approved record already carries is now marked frozen, and refuses to be cut.** On a
  `--revise` run the draft re-derives most of the invariants the approved body already holds. Cutting
  one at the checkpoint would change approved content outside the supersession comment trail, which
  is the one place a superseded record state is reconstructible from. Those lines are now marked
  where you read them, and typing one's number is refused with the reason and the route stated: the
  change belongs in the drafted body under the revision path. An epic with no record, and one whose
  record is still open, are unaffected — an open body is edited in place by design, so nothing about
  it is frozen.

## 0.64.0

- **The decision-record checkpoint now shows you every invariant and every risk the drafting model
  added.** The stage has always labelled each invariant and each risk as yours or its own, and
  checked each quotation against what you typed. None of that ever reached your screen: the
  checkpoint listed the refuted alternatives and nothing else, then the labels were stripped and the
  record was filed. A constraint the model invented on its own became binding on the build without
  anybody being shown that nobody had asked for it.

  The checkpoint's list now holds all three kinds — every refuted alternative, under the decision it
  belongs to, then every invariant the model added, then every risk it added — numbered as one
  sequence from 1, in the record's own section order. One typed selection cuts any of them, whatever
  kind it is, and the cut lands before the record is filed.

  **An invariant or a risk you asked for is not listed.** That is your own definition of the epic,
  and striking it is a revise rather than a cut — the same treatment the planning gate gives an
  acceptance criterion you asked for.

  The list is no longer assembled by the drafting model. It comes from the same checker that builds
  the planning gate's checklist, and the stage transcribes it, so a line the model added can no
  longer quietly fail to reach you.

## 0.63.0

- **`/nxs.distill` no longer substitutes a diff when a recorded revision cannot be reached.** The
  single-repo fallback that re-derived the diff from the commit which introduced the queue entry is
  gone, and so is the prompt that asked you for a replacement base and head. A failure from diff
  derivation — an unreachable recorded base or head included — now blocks that one entry, reports
  the tool's diagnostic, leaves the entry's files untouched, and lets the rest of the run drain.

  This is a behaviour change. The fallback fired on a stale or shallow checkout just as readily as
  on a legacy entry whose history was rewritten, and on that far more common cause it wrote a
  different change's diff permanently into the concept store. A blocked entry is recoverable; a
  wrong concept page is not. The block names both remedies: update the checkout the range points
  into, or correct the recorded range stamp in the entry's `close-record.md`, then re-run. A blocked
  entry is never auto-deleted and is rediscovered by the next run.

- `/nxs.distill`'s command document now states each of its rules once, at the step that acts on it.
  The closing rule recap is gone, the three entry kinds have one contract instead of eight scattered
  restatements, the checkpoint / pull request / completion report render one run summary instead of
  three definitions of the same values, and the descriptions of the delegated programs keep the
  invocation, the consumed output and the failure action without re-explaining how each program
  works inside. Apart from the removed fallback above, a run over an unchanged queue produces the
  same checkpoint decisions, the same pull request body and the same counts as before.

## 0.62.0

- **The epic approval gate now shows you the filed set as one pre-ticked checklist.** The digest used
  to list every drafted story, then offer a separate numbered list below it saying which of them a
  plain approval would actually file, with a third group for criteria and a fourth for boundaries —
  and a number meant *add* under one heading and *delete* under another. You had to hold two sets in
  your head and diff them to know what you were approving.

  There is now one list. Every story, every model-added acceptance criterion on a story being filed,
  and every assumption and out-of-scope item appear once, numbered in one sequence, each line already
  ticked or unticked to show exactly what a plain approval files. Every line states whether you asked
  for it or the drafting model added it, and an asked-for line quotes the fragment of your own words
  it rests on. **A number flips the line it names**, in whichever direction that line is set, so one
  typed selection both adds and removes.

  What this changes for you beyond the reading: **you can now drop a story at the gate.** Previously
  only criteria and boundaries could be struck, and removing a story from the smallest usable version
  meant revise, hand-edit and re-run. Unticking one is enough, and it is treated by where the story
  came from — an asked-for story defers as an unplanned epic issue, a model-added one is discarded.
  The `## Smallest Usable Version` line is re-derived from what you actually filed, so it no longer
  reaches the issue naming a story nobody planned.

  Assumptions and out-of-scope items you *asked for* are now listed too, not just the inferred ones.
  The boundary you approve is the whole boundary; the provenance beside each line is what tells them
  apart.

  The default is unchanged: a plain approval still files the smallest usable version and nothing
  else, and an empty selection is still identical to a plain approval. The ticks are written into the
  text rather than rendered as a checkbox control, because that control cannot arrive pre-ticked
  and an untouched box would then mean *drop it* — which would make a tired reviewer lose scope by
  inaction, the exact failure this default exists to prevent.

  The checklist reaches you **inside a code block**, so the ticks and the numbers arrive as the gate
  computed them. Rendered as ordinary markdown, a `- [x]` line is consumed as a task-list control and
  the numbers are re-sequenced from the list's own position, and you are shown an unnumbered,
  untickable list naming nothing you can flip. The same rule now covers the decision record's
  refuted-alternatives cut list, where the renumbering would silently make a typed number name a
  different alternative.

- `nexus razor-offer` prints that checklist instead of the offer list. It now emits every line the
  gate renders — ticks, numbers, sizes, blockers and provenance across stories, criteria and
  boundaries — so the gate transcribes one command's output rather than hand-numbering three groups
  after it.

- **The pipeline now runs in Codex as well as Claude.** Install with
  `nexus install --harness codex`, then invoke `$nxs-setup`, `$nxs-epic`, `$nxs-analyze` and the other
  stages as skills. Both harnesses use the same authored workflows, helpers and review roles.
  Codex setup reads and updates `AGENTS.md`; approval gates accept a conversational answer when
  a choice tool is unavailable, keeping a numbered checklist and its flips in one response.
  Specialist reviews run sequentially, with disclosure, when subagents are unavailable. Claude
  remains the default and its component bodies are unchanged.
- The install, uninstall, version and deploy commands accept `--harness claude|codex`.
  Codex skills live at the account's standard skill location and can coexist with Claude.
  Updates and removal affect only the selected harness. A Codex install from a checkout is a
  generated snapshot: re-run installation after edits; Claude's live pointers still work.
- The headless epic implementation and analyze loop accepts `HARNESS=codex`, uses Codex's event
  stream and stops on a failed turn before pushing. Its default remains Claude.


## 0.61.0

- **The teaching stage leaves Nexus.** `/nxs.teach` and `/nxs.teach-plan`, the `nxs-workbook` skill,
  the `nxs-concept-extractor` subagent and the `nexus workbook` verb are no longer part of this
  package. They ship as `@sameeraperera/nexus-teach`, which installs beside Nexus into the same
  component root, under its own `nxsx` prefix: `/nxsx.teach`, `/nxsx.teach-plan`, `nxsx-workbook`,
  `nxsx-concept-extractor`, and the `nxsx` executable.

  If you teach a roadmap, install that package and use the new names; the surface is otherwise
  unchanged, and a workbook, a plan and a lesson page written under the old names are read as they
  are, with nothing to migrate. If you do not, `nexus install` simply places four fewer components.
  Either way the concept slugs the stage was written under still resolve here, as retired entries
  saying where the concept went.

  One stage changes what it does. `/nxs.decision-record` no longer pins a workbook's sources when it
  closes a record — it does not drive a verb it no longer ships. It reports that the record is closed
  and available to pin from, and the pinning is the teaching stage's own step.

- A package's install now sweeps the files its own record claims, whatever they are named. The
  sweep built its candidate set from the Nexus prefix *before* it consulted the record, so a
  component under any other prefix was never a removal candidate for anyone — including the package
  that placed it, which is the only thing entitled to clear it. A second package could add
  components and never retire one. Nexus's own sweep is unchanged, and still leaves another
  package's files alone.

- The package now publishes the sources of the five libraries a second Nexus-ecosystem package
  builds against — workspace resolution, the delivery config, epic resolution, the record digest
  and the release identity — under `@sameeraperera/nexus/lib/<library>/<module>`. Nothing about an
  existing install changes: the executable is still one self-contained bundle, and these sources are
  a build-time surface for another package, never a runtime dependency. It exists so the teaching
  stage can ship separately without a second copy of Nexus's workspace and epic resolution going out
  of step with this one.

## 0.60.0

- `analyze`, `close` and `intake` now withhold the pipeline stores from the diffs they derive when
  the lead's shell is zsh. Each captured the exclusion list into a shell variable first, and zsh
  does not word-split an unquoted variable, so git received one nonsense pathspec, withheld
  nothing, and still exited 0. The failure was silent and it failed open: queue and discovery churn
  reached the close record and the conformance verdict, and a change whose only content was
  pipeline-store edits passed `intake`'s "nothing to record" refusal instead of being stopped by
  it. A lead on bash sees no change, and `distill` was already correct.

## 0.59.0

- `distill` now refuses a concept page whose `touches:` names a page the store does not hold. A
  dead edge used to pass the validator silently — the page that left took no bullet with it, so the
  edge matched itself on both sides — and a drain could publish one without anything saying so. The
  check runs both on the whole store and on the handful of changed pages a drain validates, and it
  blocks: drop the edge, or restore the page it names.
- `setup`'s install and uninstall verbs now share a component root with other packages instead of
  owning it. Each install records the files it placed, and removes only those; a file another
  installed package placed is left alone, and uninstall clears this package's set rather than
  every file carrying the namespace. An install that overwrites a file another package also ships
  says which ones, and that whichever package installed last is the body that runs. An install
  location that has no record yet — every one that exists today — behaves exactly as before, and
  the record it writes is what scopes the next run.

## 0.58.0

- `/nxs.teach` now earns a **reference page** for a concept the session drills a second time. The
  brief and the session's report name the concept, and the prose file may carry the page under a
  `reference` key. The lesson is still written when the page is left out, and every later session
  names the concept again until its page exists. The page renders beside the lessons from the
  workbook's `reference/` folder, and each lesson that drilled the concept links to it from its
  warm-up. The render refuses a reference file that names other than one concept, covers a concept
  no written lesson taught or another file already covers, or runs past five hundred words
  (epic #481, decision record #659).
- A printed workbook page no longer clips a long line of code. On paper a code block now wraps
  instead of scrolling, so every committed workbook re-renders once and `nexus workbook check`
  reports its pages as changed until it does.

## 0.57.0

- `/nxs.epic` and `/nxs.decision-record` now tell the lead which form an HTML mockup's link will
  take **before** approval: the approval digest carries the renderer the intake answer resolved, so
  a lead who wanted the other form can abort, configure and re-run rather than discover it on an
  issue that is already filed. After publishing, the stage says on the console which form it
  actually filed, so falling back to the plain link is never silent. A repository that names no
  renderer files exactly the bodies it filed before. A private store with a renderer named is a
  warning the lead decides on — a renderer cannot read a private store yet — never a refusal.

## 0.56.0

- `/nxs.epic` and `/nxs.decision-record` now build an HTML mockup's reference from a renderer a team
  names, so a reviewer following that link in a filed issue opens the mockup as a page instead of
  reading its markup. The team declares one address template carrying a `{url}` slot, and the
  filing stage substitutes the asset's commit-pinned address into that slot verbatim. Every other
  asset — and HTML in a repository that names no renderer — keeps exactly the reference it had
  before. A named template that is not an absolute web address, or that carries no slot, stops the
  stage at intake, before the draft exists.

## 0.55.0

- `/nxs.epic` now deletes its own run folder (`nexus planning-dir remove`) once every issue it will
  file exists on GitHub — the epic and every story issue on the full-epic path, every stub issue on
  the decomposition path — so a checkout no longer accumulates drafts of work that already shipped
  as issues. Any ending short of a complete filing (an `⚠️ INCOMPLETE` create-story run, a failed
  stub or gist post) leaves the folder untouched, so the same run can be repeated against it exactly
  as it could before this release.

## 0.54.0

- `/nxs.epic`'s decomposition path (Phase 2b) and story-filing path (Phase 6) now write every
  transient work-item — the stub bodies, the discovery gist files, and the per-story issue
  work-items — into the run's own `RUN_DIR`, the same folder the draft and its source text already
  live in, instead of a separately named scratch location. Everything one run will ever file from
  is now readable from one place, before and after it is sent (decision record #646).

## 0.53.0

- `/nxs.setup` now appends a `.nexus/tmp/` line to `.gitignore` when one is not already present,
  idempotently. Planning drafts and materialized epics both assume that exclusion; making it true
  once at setup replaces every planning run re-checking it for itself.
- `/nxs.distill`'s drain scan now states explicitly that a planning run's folder
  (`.nexus/tmp/planning/<run-name>/`, decision record #646) is never a drainable entry and is never
  recursed into — it sits one level deeper than the `<kind>-<n>/` shape the scan looks for and
  carries no close record. No behaviour changed; the scan already skipped it by construction, and
  this is the explicit guard against a future change accidentally teaching it to recurse there.
- `/nxs.epic`'s Phase 4 notes on the source text and the assets-intake result now describe them as
  staying inside the run's own folder rather than "session scratch", matching the folder's new home.

## 0.52.0

- `/nxs.epic`'s approval digest, its resume report and its revise report now all name the
  repository-relative path to the run's full draft (`${DRAFT_DIR}/epic.md`) beside what they show,
  instead of pointing at an unnamed "session scratch". The digest is a condensation; naming the full
  draft beside it lets the reviewer check the condensation instead of trusting it, and a `revise`
  or a resume both read back the exact path just reported.

## 0.51.0

- `/nxs.epic` now drafts an epic into a per-run folder inside the checkout, under the gitignored
  `.nexus/tmp/planning/`, instead of the invoking harness's own session temp directory. A lead can
  now open the full draft in the same editor that already has the checkout open, and a resume check
  finds a pending draft by listing that folder (`nexus planning-dir list`) rather than reaching
  outside the repository. The new `nexus planning-dir` command (`ensure` / `list` / `remove`) is the
  deterministic tool layer decision record #646 asks for: every phase of one run agrees on the same
  path, and removal runs behind a guard that refuses any name that is not a plain folder under the
  planning namespace.

## 0.50.0

- `epic`, `decision-record`, `distill`, `discover` and `teach` no longer load the `nxs-prose-style`
  skill, and the skill is removed from the package. Each of those five stages now carries one short
  rule block directly above the step that writes a human-facing artifact. The block states the six
  plain-language form rules, one before-and-after sentence pair, and the text the rules never touch.
  A lead sees the same artifacts drafted under the same rules, stated where the model is about to
  write instead of in a file loaded at the top of the stage. The two content rules, write concrete and
  add nothing, stay in each stage's prose convention.
- The `epic`, `decision-record`, `distill`, `discover` and `teach` command bodies, and the razor
  skill they load, are rewritten in the plain register they ask for: no em-dash asides and none of
  the coined words the removed skill forbade, and each file is shorter than before. No stage decides,
  gates or refuses anything differently. Every heading, gate name, command line and counted limit
  reads as before. A lead should see the same stages draft plainer artifacts, because the largest
  text in the model's context is now an example of the wanted style instead of a counter-example.

## 0.49.0

- `epic`, `decision-record`, `analyze` and `close` now write a cross-repository issue reference in
  the qualified `owner/repo#N` form on any surface published outside the repository the issue lives
  in. In a multi-repo workspace the issues live in the repository `epic-repo` names while the code
  and the pull requests live in a member. Before this release an `analyze --pr` review posted on a
  member's pull request said "epic #114", and `#114` resolved to an unrelated issue in the member
  repository. A reference written onto a surface in its own repository — the close comment on the
  epic issue, a story body — stays bare, because qualifying it there would add noise and no
  information.
- The materialized `epic.md`, the analyze receipt and the close record now declare the repository
  their bare numbers resolve against. `epic.md` and the close record carry an `issues_repo:`
  frontmatter key, and the analyze and close machine blocks carry an `issues_repo:` field beside the
  existing `repo:` field, which names the code repository. Both keys are omitted when the two
  repositories are the same, so a single-repo project's artifacts are unchanged. A reader that finds
  no key resolves the numbers against the repository it already knows, exactly as before.
- `analyze --pr` now names the target repository when it publishes its review or its comment. A
  member-qualified `--pr owner/repo#N` previously let `gh` pick a base repository from the
  checkout's remotes, which is the same failure the previous release fixed for the pull-request
  reads.

## 0.48.0

- `analyze`, `close` and `distill` now read the trunk and the pull request from the repository the
  work is contributed to, not from the checkout's `origin`. A lead who works from a fork has an
  `origin` naming their own copy: it carries no `pull/<N>/head` ref for a pull request opened
  against the canonical repository, and its `main` can be far behind the merge. Before this release
  `analyze --pr` failed to fetch the pull request's head in such a checkout, `close --pr` cut the
  distill branch from the fork's stale `main`, and the close record stamped the fork as the
  repository the work landed in. The rule is now: read `upstream` when the checkout declares that
  remote, else `origin`. Pushes are unchanged and still go to `origin` — the lead pushes the distill
  branch to their own fork.
- `analyze` and `close` also name that repository when they ask GitHub about the pull request.
  Left to itself `gh` picks a base repository from the remotes it finds, so in a fork checkout its
  answer and the fetch's answer could be two different repositories, where one pull-request number
  means two different pull requests.
- Stages that resolve the trunk in shell ask the toolkit for it (`nexus trunk`, and `nexus trunk
  --form remote` for the remote alone) instead of writing `origin/main` out, so the stage bodies
  and the `--pr` machinery cannot answer the question differently. A checkout with no `upstream`
  remote behaves exactly as it did before.

## 0.47.0

- `epic`'s approval digest no longer drops the assumptions and out-of-scope items the drafting model
  inferred. They are the boundary the smallest usable version was drawn inside, so a plain approval
  now files them, and the digest calls each one out in a numbered **Boundaries** group. Naming a
  number deletes that item before filing. Before this release a plain approval deleted every
  inferred assumption and exclusion, and an epic could file with both sections empty.
- `epic`'s approval digest now files the acceptance criteria the drafting model inferred on a plain
  approval, as the razor always stated. They are listed under **Inferred criteria**, and naming a
  number deletes that criterion. Before this release a plain approval deleted them all, so a filed
  story could be left with one criterion or none.

## 0.46.0

- `/nxs.decision-record` gains Phase 4 step 8: when step 6 closes the record and a committed workbook
  plan teaches the epic, the stage pins each learner slice's **sources** with `nexus workbook pin
  <slug> --epic <n> --sources <file>`. Sources name the record section stating the invariant the
  slice's story implements, and one exemplar file already in the tree. Pinning at approval puts the
  sources in place before any lesson in the epic is written. A Phase 4.5 re-close runs the same step.
  A record left open for review pins nothing, and the report tells the lead to run the step once it
  is closed. In a workspace the verb reads the epic and its record from the hub. A record that is not
  approved yet, or one closed as not planned, pins nothing and is not an error; a slice already
  pinned keeps its sources; a handoff slice or a scaffold is never pinned, and a plan carrying sources
  on one is refused. Every learner slice of the epic is pinned together or none is, and a re-approval
  of the plan keeps sources already pinned.
- Pinned sources are checked against what already exists, so a lesson's grounding is traceable: the
  section must be a heading the decision record carries that holds no other section. A refuted
  alternative names the decision heading that states it — an invariant under Constraints & Invariants
  takes its alternative from a Key Decisions entry — and must be one that decision states, with what
  it lost on. It is owed whenever the named section itself states one, and when the record states
  none it is omitted rather than held as a placeholder. The exemplar must be one file present in the
  repository. Any mismatch refuses the whole pin and writes nothing.

## 0.45.0

- `epic` accepts `--assets <path>…`: local diagrams, mockups and sketches the filed issues should
  carry. The draft names them by local path and nothing leaves the machine before the approval gate;
  on approval each file a body references is published into the team's declared asset store, one
  commit per file, and the local path is replaced with a reference pinned to that commit — an image
  renders inline, every other file (HTML included) is a link to the version approved. A missing path
  or two files sharing a name stops the run before drafting; a declared file no body mentions is
  reported and not published; a repository that declares no store says assets are unsupported once
  and files the same issue bodies it filed before. The approval digest names the store and its
  visibility, and warns — without refusing — when a public store backs a private issues repository.
  A run resumed after `revise` recovers the declared assets from the draft folder, so the rewrite
  and the clean-body assertion run on the resumed filing as they do on a first one. The store (`asset-store`, `owner/repo` or `owner/repo@branch`) and the per-file cap
  (`asset-size-cap`, default 5 MB) are declared once, in the same settings block as the issues
  repository, and a hub may declare them for every member.
- `decision-record` accepts the same `--assets <path>…`, on a first filing and on `--revise`: the
  record sub-issue carries the diagram the decision was made against, published only after the
  pre-filing checkpoint is answered with an approval and referenced at the commit that published it.
  A revision's new assets are new commits even when they reuse a file name, so every reference in
  the superseded body still resolves. A repository with no declared store files the record without
  them and says so once.

## 0.44.0

- `/nxs.teach-plan` gains Phase 7 — the **approval gate**. `nexus workbook gate <name>` refuses, in
  code, a draft whose coverage verdict is missing, names a gap, or is contradicted by a fresh check of
  its slices, and names every gap. A clean draft prints one digest for the whole roadmap, however many
  epics it spans: every slice in order with its mark, each split story with its parts, each scaffold
  beside the slice that forced it, each removed concept beside the learner's phrase, the phrases that
  matched nothing, and whether the focus matched no story. The agent shows it word for word. The
  reviewer may change a slice's mark with `--mark <story>=learner|handoff`, which rebuilds the draft
  from the recorded judgements and prints the gate again, or approve.
- Approval, `nexus workbook gate <name> --approve --commands <file>`, writes the **committed plan**
  the `/nxs.teach` session teaches from. It refuses a draft that changed after the gate was printed,
  refuses without reviewer-declared suite and grading commands, and refuses — naming each story —
  when a story on the issue graph changed since the roadmap was resolved. Every story is pinned to its
  state at the moment of approval. Lesson names come from each slice's identity, one branch per story
  is prefixed with the workbook, each slice records its own epic, and the dependency edges between
  slices are recorded. None of the learner's interview words reaches the committed workbook.
- `/nxs.teach` now teaches a plan with **split stories and scaffolds** step by step: a split story's
  next part is taught once the previous part's exercise is finished, each part has its own lesson, and a
  scaffold is taught by writing its lesson. A handoff prompt names the epic its own slice belongs to
  and never lists a scaffold among the slices to leave alone. A slice's **pinning test is written on
  arrival**: the brief asks for it when the plan holds none, and at a handoff the session asks for the
  handed-off slice's test and the next story slice's test before it writes the prompt. A test is
  recorded once and never rewritten.
- A `/nxs.teach` session that stopped on drift can now be continued: the learner **re-approves** the
  plan through `/nxs.teach-plan`. The rewrite keeps every slice up to the last written lesson first and
  unchanged and plans only the rest, so no written lesson is taught again and no concept is introduced
  twice. Re-approval pins the changed story to its current state, reuses the committed plan's commands,
  and refuses — leaving the approved plan, its lessons and its pages unchanged — a draft whose coverage
  is not clean, one not planned over the taught part, or one whose merge renamed a concept identifier a
  written lesson carries.
- An approved plan now renders a workbook **home page**: every slice in plan order with the slices it
  depends on, including the edges from one part to the next and from a scaffold to the slice it serves.
  A slice with a written lesson links to its page, one without is shown as not yet written, a handoff is
  marked as handed off, and a scaffold as a teaching step. Approval, every `/nxs.teach` session, and
  `nexus workbook render` and `check` all produce it from the plan and the lessons, so it exists before
  any lesson is written, stays current after each session, and needs no network to display.

## 0.43.0

- The `/nxs.epic` approval gate now **checks the set you approved before it edits anything**, so an
  addition whose prerequisite you did not also take is caught instead of quietly re-wired. The gate
  used to re-parent a dropped story's dependents onto that story's own blockers first, which left
  every approved set closed by construction and the closure rule unable to fire in the direction the
  addition convention added it for. It now re-checks closure over the graph as drafted, returns to
  the choice naming both stories, and re-parents nothing on your behalf: you take the prerequisite
  too, or drop the addition.
- The epic's **`complexity` rollup and the needs-design label are now checked against the stories you
  actually filed**, not only re-derived by hand. The rollup may not sit below the largest size in the
  filed set, and it may not sit above it while `complexity_drivers` states nothing that raises it.
  How far cross-story integration raises it is still your judgement — what is checked is that the
  judgement was made over the set that shipped, and stated.
- The gate's offer list takes its **order and its numbering from the checker** rather than deriving
  them again in prose, and `/nxs.epic` derives the filing body — provenance labels and the ordering
  block removed — with the same checker, which asserts what it wrote. Only the two groups a selection
  can act on are numbered now: what a plain approval files is shown as plain bullets, so no number
  names an action the selection has no meaning for.
- A deferral stub written for a single story now says `deferred: 1 story`, the form the deferral
  floor reads back, so a one-story deferral is recognised as the floor and defers nothing further.

## 0.42.0

- The razor's rule set now describes **two gate conventions over one shared shape**, rather than one
  convention it asserts for both gates. The shape is unchanged — numbered prose grouped by parent,
  coarse actions, a typed list of numbers, an empty selection identical to a plain approval, and
  nothing applied to content a prior partial run already filed. The planning gate's convention is
  **addition**, and the rule set states exactly what a plain approval files and what happens to each
  group the reviewer does not take. The decision-record checkpoint's convention is **removal**, and
  the rule set says why that gate has nothing to add to: a refuted alternative is not scope. The
  precedence clause still holds across the split — where a stage's own wording disagrees with the
  rule set, the rule set governs.

## 0.41.0

- Scope you asked for that the smallest usable version does not need now **survives as a planned-later
  item** instead of being dropped at the gate. After the epic's own issues are filed, `/nxs.epic`
  files one epic stub carrying the titles of the asked-for stories you did not take — through the
  same stub producer, the same unplanned label and the same resumability the oversized path already
  uses, so planning it later meets this same command and this same gate. It carries story titles
  only: a deferred title is drafted again when it is planned, so no acceptance criteria travel with
  it. Its source line names the originating epic by issue number. Scope the drafting model added that
  you declined is still discarded and carries into no stub, and an epic whose smallest usable version
  needed every asked-for story files no stub at all. The stub's number is recorded back on the draft,
  so re-running a partly completed filing never files a second one. The chain terminates at a floor:
  a planning run that consumes a single-story deferral defers nothing further.

## 0.40.0

- Adding a story at the `/nxs.epic` gate now re-derives what the story set determined, the way
  removing one always has. The epic's `complexity` rollup, the **needs-design** label that follows
  from it, and any utilization-risk banner in the body are re-derived in **one step**, fired by any
  difference between the drafted story set and the filed one — in either direction. Additions that
  carry the epic past the threshold gain the design warrant; ones that leave it below do not get it.
  A warning the filed epic still carries describes the story set that was actually filed, not the
  draft as first written. The same step re-checks closure over the filed set and re-runs the epic
  gate, because a set the reviewer assembled at the gate has been checked by nothing until it does.

## 0.39.0

- **The `/nxs.epic` approval gate now offers additions instead of cuts.** A plain approval files the
  smallest usable version and nothing else. Every other story is offered in one stably numbered list
  under *Additions*, and you file it only by naming its number. The stories you asked for sort first
  and are rendered as asked-for, each carrying verbatim the fragment of your own words the drafting
  model cited for it — so a story claiming your authority is a claim you can reject in the one place
  you are already deciding. Within each group the order follows what unlocks what, never a ranking by
  value. A model-added story you do not take is discarded and leaves no trace. The inversion is at
  story granularity only: a model-added acceptance criterion, assumption or out-of-scope item on a
  story that *is* being filed stays opt-out, listed under *Removals*, and one typed selection covers
  both directions. An empty selection is still identical to a plain approval.
- Every **story heading** in a drafted epic now carries a provenance label, because a story's label
  is what decides whether it is filed by default. `nexus razor-check` blocks an unlabelled heading and
  checks an `asked` heading's fragment against the run's source text like any other citation.

## 0.38.0

- The smallest usable version an epic names is now **checked before you see the approval gate**, not
  taken on trust. `nexus razor-check` walks the draft's ordering block over the
  `## Smallest Usable Version` line: a name matching no story stops the run, and so does a story in
  the set that waits on a story the set leaves out — the finding names the draft, the story and the
  blocker, so the fix is obvious without hunting. A set that cannot run is never rendered to a
  reviewer. The same rule is applied a second time at apply time, over the set actually approved for
  filing. A draft with no such section raises nothing, and no minimum-count rule is added anywhere.

## 0.37.0

- `/nxs.epic` now settles the story order **while it drafts**, not after you approve. A drafted epic
  carries one `## Implementation Order` block naming each story's blockers by title, the approval
  digest shows you what each story waits on beside the story itself, and filing derives its sequence
  from that same block — so the ordering you approved is the ordering that gets filed. `nexus
  razor-check` blocks a draft whose block leaves a story unplaced, names a story that does not
  exist, or forms a cycle. The block is drafting-time only: it is removed when the filing body is
  derived, and the assertion that no drafting-time token reaches an issue now covers it, because
  once the issues exist GitHub's own dependency edges are the graph.

## 0.36.0

- `/nxs.teach-plan`, the planning phase that turns a planned **epic** into a teaching roadmap, gains
  Phase 6 — the rewrite. `nexus workbook rewrite <name>` replaces the plan draft the planning pass
  just wrote with one whose slices are **ordered** and in which every concept is introduced once and
  assumed thereafter. The order respects the roadmap's dependency edges and, among the orders those
  edges permit, takes at every step the slice introducing the fewest concepts not yet introduced;
  ties break by ascending story number, so a roadmap rewritten twice with nothing changed holds the
  same slices in the same order. Ownership follows from that order: a concept belongs to the first
  slice that reaches it, and every later slice that proposed the same concept now records it as
  assumed. A slice whose every concept an earlier slice already teaches stays in
  the plan and introduces nothing, so its story is never dropped. With `--declare <file>` the phase
  also removes what the learner said in the interview that they already know, reporting back which
  of their words matched no concept the roadmap teaches. A slice that would introduce more than four
  new concepts — the ceiling for what one sitting can carry — now becomes the fewest parts that all
  fit, spread as evenly as those parts allow, sitting consecutively where the original sat and each
  naming the same story; a later part assumes what the earlier parts taught. The plan draft
  therefore admits **several slices for one story**, each saying which part of it it is, where
  before one story was always one slice. Where a slice assumes a concept that no permitted ordering
  of the real work could introduce beforehand, the rewrite inserts a **scaffold** immediately before
  it — a teaching step that teaches exactly one concept, names no story, is identified by that
  concept and records which slice's assumption forced it. Reordering is tried first, so a concept
  some permitted order could deliver in time gets that order rather than a scaffold; a concept no
  story introduces at all is scaffolded; a concept only a handed-off story would introduce never is.
  The draft contract therefore also admits a **slice with no story**. Each handoff slice is then
  placed immediately before the earliest learner slice it unblocks, with several handoffs for one
  slice forming one block before it, and a handoff that unblocks nothing ordered after every learner
  slice — so a coding agent is handed the non-focus work at the step that needs it rather than all
  of it at the start. The rewrite then checks the finished plan
  for coverage and names **every** gap: a learner slice assuming a concept no earlier learner slice
  introduces, and — named as such, with the story it came from — a learner slice assuming a concept
  only a handed-off story would introduce, which says the focus boundary is drawn in the wrong
  place. A concept no story on the roadmap introduces at all is background, not a gap. The plan is
  written whatever the verdict and carries it, but the phase stops rather than handing a plan with
  gaps to approval. The rewrite reads no story text and no issue graph, so the planning session
  still holds neither.

## 0.35.0

- `analyze --pr` now resolves a pull request to the stories it actually implements. A reference in
  the pull-request body counts only when it names the issues repository **and** says the pull
  request takes the work on — a closing keyword, `implements` or `part of`; a bare number, a
  reference to another repository, and a story the body merely cites as background no longer reach
  the story list. **Breaking:** a pull request whose only signal was an unqualified mention in its
  body now stops the gate instead of resolving. Pass `--story <n>` — which now replaces candidate
  gathering entirely, reading no other text — or add a claim of scope to the body. Because the
  story list is stamped verbatim onto the receipt the epic aggregate trusts, a lead should dismiss
  or edit reviews published by `analyze` before this release on any epic still open: a receipt
  written under the old rule can still name stories nobody read, and `close` will pass on them.
- `analyze --pr` no longer stops on a number that matches no issue: it is set aside and named in
  the refusal, while a genuine GitHub failure — an unreachable host, a rejected credential, a rate
  limit, a missing repository — still stops the run and reports itself.
- `analyze --pr` reads GitHub's own closing-issue links only when the pull request lives in the
  issues repository, since that linkage is same-repository by construction and a member pull
  request's numbers would otherwise collide with hub story numbers.

## 0.34.0

- `nxs-landed-reference`'s Section E gains E.2, the same-kind reconciliation: re-running `/nxs.fix`
  or `/nxs.intake` against a number that already carries an entry of that lane's own kind now
  rewrites the entry in place — wholesale, at the point of writing, announced before anything is
  replaced — instead of silently colliding or silently overwriting. A same-kind entry recorded
  against a different reference, or reached only through a linked pull request or issue, still
  refuses rather than rewrites, and an **epic**'s own materialization is never eligible for this
  reconciliation at all — only a fix or an intake entry ever is. `/nxs.intake` also refuses a
  rewrite over an entry that already recorded filed deferred-scope issues, naming them and the
  remove-and-re-run alternative.

## 0.33.0

- `/nxs.intake` now refuses a reference that carries the repository's epic classification, and
  refuses a reference whose number — or a number reached through a closing pull request or a
  closed issue — already has a `/nxs.fix` entry or an epic materialization recorded against it.
  Both refusals apply right after the reference resolves, ahead of the lane's own "this is an
  issue, not a pull request" refusal, so an epic reference is always named as an epic rather than
  being sent to `/nxs.fix` first.

## 0.32.0

- `nxs-landed-reference` gains a shared Section E stating the epic-classification refusal and the
  cross-kind collision refusal, generalized from "collides with an epic" to "collides with any of
  the three entry kinds — epic, fix, intake — that is not the caller's own." A slot is occupied
  only when the candidate entry's recorded reference resolves to the same repository, and the
  check now also reaches through a closing pull request or a closed issue, not only a reference's
  own number. `/nxs.fix`'s Phase 2 now loads this shared section instead of restating it inline,
  and gains the intake collision it did not check before.

## 0.31.0

- `/nxs.teach-plan` now plans the concepts of every story on a planned epic's roadmap after the
  interview. Each story is read
  once, by its own new `nxs-concept-extractor` subagent started with nothing but the story's
  number, and the planning session holds only the short list that subagent hands back — never the
  story's text. Every list passes a code check of shape, identifier form and size through the new
  `nexus workbook extract` verb; a bare empty list, an extra field or an over-long list counts as no
  readable list, and a refusal names what it refused cut to size, so no unchecked text of any length
  reaches the session. An identifier YAML would read as `true`, `false` or `null` is refused. The
  session then merges synonyms from `nexus workbook vocabulary`, so a concept two stories share
  carries one identifier, and the draft's vocabulary keeps every merged-away name as an alias of it.
  `nexus workbook draft` writes one stub per story —
  story, mark, introduced concepts and the new assumed concepts — as an uncommitted draft beside
  the roadmap. It writes only when every story has a checked list, and otherwise writes nothing and
  names every story that has none; a re-run re-extracts only those stories and any whose text
  changed. The draft is never written into the committed workbook, so it cannot be taught until it
  is approved.
- Every stub `/nxs.teach-plan` writes for a planned epic's roadmap now carries a mark: learner, or
  handoff to a coding-agent session the learner runs separately. A learner who named no focus in the
  interview gets every slice marked learner, read from the interview record's explicit whole-roadmap
  statement — so a story added after the interview is never handed off for that reason alone. When
  a focus was named, each extraction subagent also judges its story against the recorded focus
  words, a list without that verdict counts as unreadable, and code turns the verdict into the mark.
  The pass asks the learner nothing, a missing interview stops it before any subagent starts, and a
  focus that matched no story still writes the draft and says so. Verdict reasons are filed as
  personal records under the ignored learner folder and appear on no stub; the proposal file the
  subagent wrote is removed once it is checked, so the reason is kept nowhere else. A handoff mark builds
  nothing and starts no coding-agent session.
- A handoff stub in a planned epic's `/nxs.teach-plan` draft now carries only its story and its
  mark: no concepts, no sources and no lesson, so it never becomes a workbook page, and a stub
  offering any of them is refused. The handed-off story is still extracted and merged, and its
  checked list reaches the identifier a learner slice assumes through the vocabulary's aliases, even
  when the merge renamed what it proposed. The draft writes no
  sibling list; once approved, the shipped handoff prompt leaves every other slice of the plan —
  every other slice of the same epic included — to the learner.

## 0.30.0

- `close` no longer runs a member repository's own copy on any path: a member checkout is now a
  hard block at the workspace preflight, in both the plain and the `--pr` flow, naming the hub
  and the epic-addressed close as the replacement. The close-and-migrate path — the member-mode
  checkpoint items, the migration step, the push instruction — is deleted; a member epic closes
  from the hub instead, over its merged pull requests.
- The retired `nexus close-migration` verb (and its `preflight`/`migrate` subcommands) now
  refuses immediately, naming the replacement, instead of running the deleted migration. Its
  surviving, non-migration half — reporting a checkout's close role — is the new
  `nexus close-role` verb.
- A guard now pins that the only shipped code path removing a committed queue entry is the
  drain's own staged deletion, on its own branch; anything else that starts removing one fails
  the build until deliberately waived.

## 0.29.0

- A new `nexus queue-relocate` verb one-shot relocates every stranded entry sitting in a
  member's committed queue into the hub queue, in preparation for retiring `close`'s
  member-specific migration path: it gates every candidate entry across every present member
  before copying any of them, copies bytes without editing them, commits each entry path-scoped
  in the hub, and verifies the commit byte for byte against the source. It never removes the
  member-side copy — it prints the removal command for the lead to run as an ordinary commit.
  Re-running it against an already-relocated workspace copies nothing.
- `nexus workspace status` now names any present member whose committed queue still holds an
  entry, and says whether it has already been relocated to the hub or still needs
  `nexus queue-relocate`; the line persists until the member-side copy is gone.

## 0.28.0

- distill/close: attributing a queue entry to a repository is no longer positional. The drain-SLO
  report, and the hub's migrated-entry attribution, now name every distinct repository an entry's
  range list names, in the order they first appear, rather than only the first range entry's
  repository — an entry that shipped over several pull requests is chased at every repository it
  touched, not just one. Resolving which repository a provenance reference belongs to is likewise
  no longer positional: when a range list names more than one repository, the drain probes each
  for the epic's own issue and requires exactly one title match, asking the lead when that is not
  decisive. A resolution failure at the repository level (a missing checkout, an undeclared
  repository) is now reported once per repository rather than once per range entry that named it.

## 0.27.0

- distill: `nexus derive-entry-diff` now carries the pull request each range entry stamped
  (`pr:`, when present) through to the derived diff and its header line, so the drain can trace
  a behavioral claim back to the change that justified it. Code anchors written by a multi-entry
  drain now append which pull request last changed each path to the anchor's role text, and a
  path a later entry renamed or deleted away is no longer anchored. A repository's stored anchor
  identifier is now its newest drained head rather than the head of whichever entry happened to
  be recorded. The structured provenance token in a concept page's frontmatter and Decision Log
  heading is unchanged; the pull requests involved are named in the Decision Log entry's body.
  An entry stamped before this pull-request field existed degrades attribution to the repository
  and short head, named as a degradation in the drain's report — never silently.

## 0.26.0

- distill: the range reader no longer refuses a repository named by more than one range
  entry — an epic closed over several pull requests in one repository now drains, where it was
  previously blocked. It reads every stamped range entry, orders a repository's entries by
  ancestry of their recorded heads (never the order they happened to be stamped in), and emits
  one diff per range entry rather than one per repository; two heads that cannot be ordered by
  ancestry stop that entry by name rather than guessing an order. `nexus derive-entry-diff` is now
  the single reader for both hub and single-repo mode — single-repo mode resolves each entry
  against its own identity instead of running separate range-reading prose, and the interim
  `range-list-unsupported` refusal single-repo mode carried is deleted.

## 0.25.0

- close: closing an epic that shipped as several story pull requests now writes every close
  artifact on ONE branch for the whole epic, cut only after every story pull request's merge state
  is gated and its stamped head is verified as an ancestor of the trunk the branch is about to be
  cut from — never a branch per pull request, and never a worktree opened before those checks pass.
  `nexus pr-worktree open --pr <N1,N2,...> --mode close --branch <b>` derives every range, verifies
  the trunk, and opens the worktree in one all-or-nothing call, printing `{ wtPath, ranges: [...] }`
  instead of a singular `range`; a failed trunk check names the pull request and tells the lead to
  `git fetch origin main` and retry. A single `--pr <N>` keeps today's singular output unchanged.
  Because every story branch commits its per-user scratch into the same epic-keyed queue path, and
  every story pull request merges before this branch is cut and trunk-verified, every engineer's
  notes are present on that one branch by construction — nothing separately gathers them.

## 0.24.0

- close: closing an epic that shipped as several story pull requests, and hits a story with no
  discoverable pull request of its own, now stops and names that story instead of reading it as an
  ordinary missing analysis — the lead is offered a choice, per story, to waive it ("shipped inside
  a sibling's pull request") or stop the close. Declining on any missing story leaves the epic open.
  A waived story is written to GitHub only after the closure checkpoint, via a new `nexus
  epic-verdicts waive-story --story <N>` command, which stamps the resolved no-pull-request marker
  label the analyze-time aggregation already knows how to skip. The close record now names every
  waived story and its waiver date in a `Waived Stories` section.

## 0.23.0

- close: closing an epic that shipped as several story pull requests now stamps the close
  record's `range:` with one entry per pull request — each naming the pull request it came from —
  instead of one entry standing in for the repository. `nexus pr-worktree range --pr
  <N1,N2,...>` derives the whole list from the one existing merge-anchored derivation, called once
  per pull request; a range that cannot be verified for any single pull request stops the whole
  close before anything is written, with no partial list.
- distill: a single-repo drain that encounters a close record stamping several `range:` entries
  for its own repository now names the entry and blocks it (continuing with the rest of the
  queue) instead of draining one entry and silently dropping the others — that shape needs #214's
  reader.

## 0.22.0

- close: closing an epic that shipped as several pull requests now gates on every story pull
  request being merged, checked before the existing currency choice gate. A story pull request
  still open stops the close and names that pull request and its story — a hard block with no
  waiver offered, distinct from the currency check's stop-or-waive choice.

## 0.21.0

- analyze/close: `nexus epic-verdicts derive|currency|combined` no longer refuses to run against an
  epic that is itself a GitHub sub-issue (the promoted-child-of-an-initiative shape this
  repository's own epics use) — the collection step now resolves the epic without demanding proof
  it has no parent, a check meant only for the `--from` entry point.
- analyze: `nexus epic-verdicts combined` now withholds the pipeline stores (`.nexus/queue`,
  `.nexus/discovery`, the workbook) from every per-pull-request change set it unions, the same
  exclusion every other derived diff already applies.
- analyze/close: the story-verdict collection now searches every repository the workspace declares
  — not only the invoking checkout's own — so a story whose pull request lives in a declared member
  repository is found instead of silently missing.

## 0.20.0

- analyze: aggregate mode now falls back to today's ordinary full-epic conformance run whenever not
  a single required story carries a verdict — previously this was reported the same as a genuine
  partial gap. Only a mix of some-verdict/some-not stories now stops and names the gap. A story
  marked with the new `no-pr-label` (resolved through the shared publishing resolver, default
  `no-pull-request`) ships without its own pull request by design: it is excluded from the coverage
  requirement and named as excluded on the epic receipt, and never counts toward either the
  fallback or the partial-gap state.

## 0.19.0

- analyze: aggregate mode now judges the epic's success metrics and any decision-record invariant
  spanning two stories against the **combined** code of every story pull request — the one
  judgment no single story's own PR can carry. The new `nexus epic-verdicts combined` read prints
  the union of each story pull request's own changed-file set (each pull request's own diff, never
  a range spanning two of them, and no worktree created); a finding only the combined set shows is
  attributed to the epic rather than to a single story, and a cross-story check the combined set
  cannot yet decide is reported as unverifiable rather than passed silently.

## 0.18.0

- close: the choice gate now recognizes the aggregate epic receipt (a `stories:` list instead of a
  single `head:`) and re-checks it with the same `nexus epic-verdicts` helper that derived it,
  rather than reading it as a stale single-head receipt. A stale story is reported by name, on
  whichever axis — code or decision-record — it failed, never collapsed into one epic-wide "stale"
  statement. `nexus epic-verdicts currency` is the new read: it re-checks each story's verdict
  against that story's pull request's current head and, when a record is named, the record's
  current digest, and reuses `pr-acceptance`'s receipt parser (now also surfacing the stamped
  `record` / `record_hash` fields) instead of a second parser.

## 0.17.0

- analyze: when an epic's stories were each analyzed on their own pull request, `/nxs.analyze` run
  against the epic now detects their published verdicts and derives one epic receipt from them
  instead of re-running conformance from scratch. A story carrying no verdict on any of its
  candidate pull requests stops the derivation and names that story, rather than deriving a receipt
  with a silent hole in it. Findings are summed once per distinct verdict, never per story, so a
  verdict covering two stories is not double-counted. The new `nexus epic-verdicts derive` helper
  is the one program both `/nxs.analyze` and (soon) `/nxs.close` call for this, sharing the
  collection, trust and recency rules record #495 already fixed for a single pull request's
  verdict.

## 0.16.0

- analyze: `--pr` now resolves the epic and stories correctly for two pull-request shapes that
  previously resolved to the wrong issues, or to none. A PR carrying its `Closes #<n>` lines one
  per commit is now read from those commit messages — GitHub's own linked-issues field reads the
  pull-request *body* alone, so such a PR looked to the ladder as though it named nothing and the
  only signal left was its branch name. And a **pull request that ships a whole epic** — one
  branch, all of that epic's stories, a branch named for the epic — now resolves to that epic and
  its own live story set, instead of being mistaken for a story.
- analyze, decision-record: what an issue *is* now comes from the repository's declared
  `github.classification` — the `epic` / `story` / `decision-record` label under
  `classification: labels`, the corresponding GitHub issue type under `classification: types`,
  either one under the legacy default — and never from the issue graph's shape. The previous rule
  ("it has a parent, and that parent lists it back, therefore it is a story") cannot tell a story
  of an epic from an epic of an initiative: in a repository that files epics under initiatives it
  resolved one level too high, so `/nxs.analyze --pr` checked the initiative's non-existent
  acceptance criteria and decision record, and `/nxs.decision-record --from` refused every genuine
  epic as `not-an-epic`. Both now read the declared marker. When the declared mode's marker is
  absent and the other mode's marker would have answered, the run stops with
  `classification-mode-mismatch` rather than working around settings that do not describe how this
  repository files issues.
- analyze: a `--pr` run that resolves no story now names every candidate it considered *and why
  each was dropped*, rather than listing the numbers alone.
- analyze: the `--pr` mode machine block now stamps `repo` (the target repository actually read —
  the member, not the hub) and `stories` (the story issue number(s) the verdict covers), full and
  untruncated. `/nxs.close --pr`'s trusted-block selection is now scoped to the repository the PR
  lives in: the author-association check, the `pr:` match, and a new `repo:` match (when present)
  are all checked against that repository, so a block copied from a different PR — possibly in a
  different member — can never be read as this PR's verdict. A block predating epic #211 carries no
  `repo:` key and is always accepted, unchanged from before.

## 0.15.0

- analyze: in `--pr` mode, the epic and the story it checks now come from a validated candidate
  ladder (`nexus pr-worktree stories`) instead of GitHub's closing-keyword linkage alone — that
  linkage is same-repository only and produced nothing for a member PR whose story lives in the
  hub. The ladder tries an explicit story reference, the PR's own linked/closing issues, the
  `Closes #<n>` trailers in its commit messages, the issue number in its branch name, and
  repo-qualified issue references in its body, validating every
  candidate against the live issue graph; a PR resolving to no story stops the run and names what
  was considered, and one resolving to several is covered, not refused. Findings are now scoped to
  only the story (or stories) a PR implements, never every story of the epic, and success-metric
  coverage — a property of the whole epic — no longer runs in `--pr` mode at all.

## 0.14.0

- analyze: `--pr` now accepts a member-qualified reference (`owner/repo#N`) or a full pull-request
  URL, not only a bare number. From a hub checkout, this opens the `--pr` role gate to a declared
  member: the run reads that member's own checkout and code, and reports the member repository
  (not the hub) as what it read. Naming a repository the workspace does not declare, or a declared
  member not checked out where the workspace expects it, stops the run and says so. A bare number
  keeps its existing meaning — this checkout's own repository — and `/nxs.close --pr` is unchanged:
  it still refuses a member outright, with its refusal message now naming close specifically.

## 0.13.0

- analyze: the gate now runs only for an epic entry. Instead of naming each non-epic kind in its
  own refusal clause, the check inverts: any entry whose recorded kind is not epic — a fix entry, an
  intake entry, or a kind added later — stops the gate with a stated reason and writes no receipt,
  so a future kind can never fall through this check unnoticed.
- distill: the two razor refusals that used to name only `/nxs.epic` as the remedy for a landed
  change that needs a new page or a changed assertion now also name `/nxs.intake`, since the change
  behind the refusal has usually already shipped. The completion report and the distillation
  pull request body both state the count of drained entries by kind — epic, fix, intake — whenever
  more than an epic drained this run.
- The fix lane's advisory warning, printed when a fix's behaviours map to no existing page or would
  change what a page asserts, now names `/nxs.intake` for a change that has already landed,
  alongside `/nxs.epic` for one that has not been built yet.

## 0.12.0

- distill: an intake entry's pull request body is now re-verified at drain time against the
  fingerprint `/nxs.intake` stamped when it recorded the change. A body edited since, or one that
  can no longer be fetched, blocks that entry with no waiver and writes nothing for it — the
  remedy is re-running `/nxs.intake` and re-approving its gate, then re-running the drain. An
  unchanged pull request drains normally.

## 0.11.0

- distill: the drain now accepts a third recorded entry kind, `intake`, written by `/nxs.intake`.
  An intake entry drains with the full epic vocabulary — it may create a page, change what an
  existing page asserts, or add or retire an invariant — unlike a fix entry, which stays bounded to
  one appended decision-log line. The checkpoint before the distillation pull request names, per
  intake entry, every page it creates, every page whose assertions change, and every invariant it
  retires. Draining an epic entry or a fix entry is unchanged, including one discovered in the same
  run as an intake entry.

## 0.10.0

- No change to how any pipeline stage behaves.
- `/nxs.intake` now lists every follow-up its pull request names as a keep-or-drop item at its
  approval gate. A kept follow-up becomes an open epic stub issue on the same terms a deferred-scope
  stub filed at `close` already does; a dropped one is filed nowhere and named in no record.

## 0.9.0

- No change to how any pipeline stage behaves.
- New: `/nxs.intake` records a design change that already landed as a merged pull request whose
  reasoning was never approved by a decision record. Give one pull request reference; the lane
  derives what changed from the diff, reads why from the pull request body, its review threads and
  its commit messages, asks only about a decision none of those explain, and renders one approval
  gate before writing anything. Draining the entry it writes is later scope.

## 0.8.0

- No change to how any pipeline stage behaves.
- Internal only: the fix lane's reference resolution, range resolution and qualification rules
  move into a shared skill that a second landed-work lane will also use, so the two cannot
  silently drift apart. `/nxs.fix` itself still writes the same entry from the same input.

## 0.7.0

- A planned roadmap can now be taught, and the teaching stage arrives as two commands rather than
  one. `/nxs.teach-plan` resolves the roadmap — from one epic issue or from a backlog query — and
  runs a single bounded interview that establishes what the learner already knows and what they
  came to learn, in one pass, once per roadmap. `/nxs.teach` writes one lesson per sitting. They are
  separate entry points because a session's references only accumulate: each names its own set and
  neither names the other's, so a session ordering a roadmap is never also holding the material a
  lesson is written from.
- Roadmap resolution refuses anything that is not a planned epic *before* the learner is asked
  anything, and refuses a query returning more than ten epics, or epics in more than one repository,
  before it fetches at all. The resolved roadmap is derived and gitignored, and it carries every
  story's body and every dependency edge, so nothing later goes back to the issue graph.
- A teaching session will now teach a story that was already closed when the plan pinned it.
  Previously any closure read as drift, which blocked every slice of a roadmap resolved from
  already-delivered work — learning from what the team has shipped was impossible. Closure still
  blocks when it happens *after* the pin.
- The analyze stage no longer counts a story issue that is still open as a conformance finding. A
  story closes when the pull request carrying it merges, and analyze runs before that merge, so open
  stories are the ordinary state at this gate. Analyze now reports them as a note asking the lead to
  close them before running close, and its severity tally counts nothing for them — a lead whose only
  blocking finding was "the stories are still open" now gets a clean gate and can fix what actually
  diverged. Close is unchanged: an open sub-issue still blocks it.

## 0.6.0

- The label that marks an epic nobody has planned yet is now `needs-refinement` instead of
  `backlog`. A lead reading an epic issue's labels can no longer mistake the marker for "part of
  the product backlog" in the everyday sense. Only the builtin default changed: a repository that
  declares its own `unplanned-label` in `settings.yml` keeps whatever it declared, and a repository
  taking the default renames its live label in place with `gh label edit backlog --name
  needs-refinement`, which keeps every issue that already carried it.

## 0.5.0

- The analyze, close and distill stages now withhold the same set of pipeline stores from the diff
  they read — the queue, the discovery store, and the new workbook store. Analyze and close
  withheld nothing before, so a lead running either against a branch that also touched a queue
  entry or a discovery folder saw that prose presented as shipped behaviour; they no longer do.
  Each stage asks the toolkit for the set (`nexus excluded-stores`) instead of carrying its own
  list, so the three stages cannot drift apart.
- A repository can now hold a workbook — a committed folder under the Nexus root that a learner
  opens — and no stage reads its pages back as behaviour.
- Everything a workbook retains about one person — the concept ledger, progress, learning records
  and the hint log — sits under a single learner folder, which one ignore rule excludes however
  many workbooks the repository holds. Nothing writes a personal record until git confirms the
  path is ignored, so a repository set up before workbooks existed cannot quietly commit a
  person's stumbles.
- A workbook session that pauses at a handoff comes back to it. Each handoff is its own record
  naming the story that was handed off; starting a session lists every outstanding one and offers
  the most recent. Resolving a handoff marks its record instead of deleting it, so what was handed
  off and when stays readable.
- A lesson is now written as prose and front matter, and the toolkit renders it to a page. Writing
  a lesson costs the prose and nothing more. An authored lesson that contains markup fails the
  render and the failure names the file, so no page's markup can be hand-written or generated by
  an agent. The render produces the whole workbook or nothing, and identical lessons render
  byte-identical pages.
- Pages take their colours and typography from the same reading-surface definition the application
  reads, so a workbook and the product look alike by construction rather than by matching.
- A page is opened by double-clicking it. Nothing is served, nothing is started, and every asset a
  page needs is a file beside it, so a lesson reads on a machine with no network. Each page states
  that it was generated and names the authored lesson, as the first thing in the file, so a
  reviewer meets it before any markup. Printing a page gives ink on white whatever the screen
  theme is, and leaves the navigation off the paper.
- `nexus workbook` is how a workbook is reached: `create` makes the committed folder and ensures
  the one rule that excludes the learner folder, `render` turns the authored lessons under
  `lessons/` into pages beside them in the order `plan.yml` gives, and `session` is what opening a
  workbook means — it lists every outstanding handoff and resumes at the story that was handed off.
  `handoff` records a pause and `resolve` marks one done. `check` re-renders the lessons and
  compares: a committed page edited by hand, or left behind by a lesson that has since changed,
  fails the check and is named, instead of being read as if it were current. It reports the drift
  and repairs nothing — re-rendering is the fix, and it stays the author's to run.
- A render that fails leaves no page behind at all, not even the last render's. A page a learner
  could still open after a failed render would be one that no longer matches the lesson that
  produced it, and nothing on the page would say so.
- In a workspace with a hub and members, a workbook belongs to the member repository whose roadmap
  it teaches. Creating one in the hub is refused and names the members it could have meant; run
  from the hub, `--repo <member>` says which one.
- A lesson can declare an interactive widget where it belongs in the prose, as a fenced block that
  stays ordinary markdown, and the renderer resolves it against a shared component library. A
  declaration naming a component the library does not hold fails the whole render and names the
  missing component, so a page with a hole in it is impossible rather than unlikely. A widget's
  content is in the page at render time and interaction only reveals it, so an untouched widget
  still prints. The library ships empty; the first component arrives with the stage that needs it.

## 0.4.0

- The epic, decision-record, discover and distill stages now write plain language as they draft,
  instead of handing a finished draft to a separate prose translator. A lead reads the same plain
  prose at the approval gate. Each stage reaches that gate in a fraction of the time, because the
  translator's repeated re-reading of the artifact and its sources is gone.
- The setup stage no longer adds an ignore rule for the translator's scratch copies, because no
  stage writes one any more.

## 0.3.0

- The discover stage can now settle what a person will see, not just what the system will do. A
  ticket whose decision is a user-facing surface is flagged as one, and the stage offers a few
  plain-text wireframe variants and asks you to pick before it rules — so the sketch is the
  instrument the decision is made with, not an illustration drawn afterwards. The chosen variant
  is recorded in the resolution itself, which is what the epic stage already copies onto the
  backlog stubs it files, so the sketch reaches the issue without a separate document to lose.

## 0.2.0

- **Breaking.** The second command name is withdrawn. Every stage — setup through distill — now
  runs through the one `nexus` command, and an invocation using the old second name fails. Nothing
  in the release needs a Python interpreter any more, so a machine with no Python runs the whole
  pipeline.
- The epic, decision-record and discover stages now refuse a draft that carries scope nobody asked
  for. Every scope-bearing item states where it came from, and a draft that breaks the counted
  limits is sent back rather than filed.
- A reviewer at the epic approval gate can cut a story from the draft in one action, instead of
  restating the epic to get a smaller one.
- The epic, decision-record, discover and distill stages hand their drafted artifact to a prose
  translator before a lead reads it, so what comes back is in plain language rather than the
  drafting voice.
- The sequencing page is retired. The backlog query is now the only inventory of unstarted work,
  and the ordering a lead follows is the blocked-by graph on the issues themselves, so the epic
  stage no longer maintains a wave table that could go stale against the issues.

## 0.1.0

- Nexus installs from the public registry instead of being cloned. Both toolkits land on your
  path from one install, and the components travel inside the package, so every stage from setup
  through distill runs without a checkout and without a second fetch after installing.
- The Nexus components are no longer committed in your own repository, so a component change no
  longer shows up in your own diff. From this release on, a change to what the epic,
  decision-record, analyze, close or distill stage decides is reported here instead.
- Running any stage leaves no interpreter byte-code behind in the repository it ran against.
