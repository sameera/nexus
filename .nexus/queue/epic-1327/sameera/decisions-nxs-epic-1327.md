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
