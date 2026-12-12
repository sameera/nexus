## 2026-12-12 — Run the registry lookup in a detached process
- **Choice:** Read the last result from a per-user cache and refresh it in a detached invocation of the existing executable.
- **Why:** The registry result can be saved after the command exits without adding another executable to the release.
- **Refuted alternative:** Run an unawaited fetch in the command process, where command exit can terminate the lookup.
