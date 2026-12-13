## 2026-12-13 — Home repository for a bare reference when no epic repository is declared
- **Choice:** `nexus landed-change` falls back to the checkout's canonical git remote (`upstream`, else `origin`) for a bare `#n`, and `changeKey` returns null when the home is still empty, so the change is reported not recorded.
- **Why:** The default single-repo setup declares no epic repository, and #1193 AC1 needs the line written there; reading the remote from git keeps the docs tree free of GitHub calls (G24).
- **Refuted alternative:** Only return null for an empty home, which never throws but leaves every bare-reference fix unrecorded in a single-repo checkout; or `gh repo view`, which is a GitHub call in docs mode.
