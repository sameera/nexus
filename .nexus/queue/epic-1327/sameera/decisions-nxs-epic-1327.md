## 2027-01-01 — Settings entry key for a feature flag
- **Choice:** one flat `<stage>/<flag>: on` line under `feature-flags`.
- **Why:** the settings parser reads two levels only, and stage names hold dots.
- **Refuted alternative:** `<stage>.<flag>`, which cannot be split without guessing.

## 2027-01-01 — Declaration form of a feature flag
- **Choice:** a `flags` map in `steps.json`, each `add`, `drop` or `swap`/`with`; a replacement is not listed in `steps`.
- **Why:** the replacement takes the original's place and entry modes, so it needs no entry of its own.
- **Refuted alternative:** a flag field on each step entry, where a flag naming an undeclared step cannot be stated or checked.

## 2027-01-01 — A --dir that is not a directory is refused
- **Choice:** `stage-steps --dir` on a missing path fails and prints no path.
- **Why:** a mistyped path would otherwise turn every flag off without a message.
- **Refuted alternative:** search upward from the missing path.

## 2027-01-01 — stage-steps checks settings readability itself
- **Choice:** `stage-steps` reads each settings file that is present before it uses the shared settings reader.
- **Why:** the shared reader skips a committed file it cannot read, which would turn every flag off without a message.
- **Refuted alternative:** make the shared reader throw, which changes what every other stage does.

## 2027-01-01 — A refusal is one line
- **Choice:** line breaks and control characters in a refusal are shown escaped.
- **Why:** a given value or a parser's message could otherwise start a line with a path.
- **Refuted alternative:** escape only the given values, which leaves parser messages multi-line.
