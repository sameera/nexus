## 2026-12-26 — The clarification asked beside its gate question gets a typed non-answer
- **Choice:** At the clarification task's open-questions stop, the script accepts the seeded clarification as an optional second question and replies with text that picks no option. A new `withoutLabels` matcher field keeps an approval or a repeated gate question that mentions the dot files out of it.
- **Why:** A correct Sonnet 5.6 run asked both in one call, and choosing an option would settle the clarification that the task needs to stay open.
- **Refuted alternative:** Answer the second question by position, as the feature question is answered.

## 2026-12-26 — An unasked right-size question is a consequence only when the refusal came before its point
- **Choice:** When a refused question ended the run early, "asked 0 time(s)" is reported by an outcome check and so marked as a consequence. It stays a direct failure when the refused question was the approval, or when nothing was refused.
- **Why:** A stage that asks for approval has already passed the right-size point, so the missing question is its own fault and not the refusal's.
- **Refuted alternative:** Move the whole right-size check to the outcome checks, which would also excuse a stage that skipped the question.

## 2026-12-26 — An ended trial is saved with a missing grade before it is graded
- **Choice:** The trial runner saves the result with a missing grade, reports it through `onEnded`, and saves it again once the grading call has ended. The suite run replaces the same entry.
- **Why:** Continue already fills missing grades from the kept records, so a crash during grading costs one grading call and not a stage run.
- **Refuted alternative:** Take grading out of the trial runner and do it only in the suite run, which would leave a trial run by itself without a grade.

## 2026-12-26 — The grader is told to state a rule by what it requires
- **Choice:** one line was added to the grader's instructions after the baseline was graded.
- **Why:** the known-defect check showed the grader naming a rubric section that holds several rules, and a grade must name the rule that failed (G20). No grade in the baseline has a fault, so no recorded rule name is affected.
- **Refuted alternative:** loosen the check to accept any fault, which leaves the rule unnamed.
