## 2026-12-20 — The ID step refuses a draft with no weakening lists
- **Choice:** A full run, and an answer run whose review must run, refuse a draft that has no `weakening` field.
- **Why:** The field is always written, even empty, so a skipped review cannot pass as a clean one.
- **Refuted alternative:** Treat a missing field as two empty lists.

## 2026-12-20 — The mechanical check records its reviewer state for the weakening review
- **Choice:** The recorded test check sets `reviewer` to ran, or reused when the weakening review is carried, and sets every `fit` to null.
- **Why:** Earlier releases refuse a missing fit and a reviewer state outside ran, skipped or reused, so the old fields keep valid values.
- **Refuted alternative:** Drop the `fit` and `reviewer` fields; an earlier release's close would then refuse the verdict.

## 2026-12-20 — A new draft's `testFit` is still parsed and then ignored
- **Choice:** The draft reader keeps accepting `testFit` and the ID step does nothing with it.
- **Why:** A draft written by an earlier release's analyze prompt does not fail on a field it was told to write.
- **Refuted alternative:** Refuse a draft that carries `testFit`.

## 2026-12-20 — Close reads an old grade through one mapping, and a new result first
- **Choice:** Close takes a guarantee's `testResults` entry when a verdict has one, else maps its old mark: tested to passed, failing to failed, judged to nothing.
- **Why:** D6 requires old verdicts in flight to show their real pass and fail facts.
- **Refuted alternative:** Read only new-format verdicts and show old ones as nothing.

## 2026-12-20 — Unchanged-head answer run carries the weakening lists, absent included
- **Choice:** An unchanged-head answer run never requires the weakening review; it carries the earlier verdict's lists, and leaves the field absent when that verdict predates the review.
- **Why:** Writing empty lists would mark a verdict as reviewed when no review ran, so a later trunk-merge-only moved head would carry them and the pull request's changes would never be reviewed (G6).
- **Refuted alternative:** Record empty lists on the unchanged-head run, so the field is always written (D10's wording).
