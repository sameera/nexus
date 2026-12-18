---
feature: 'PR-Driven Delivery'
---

# PR-Driven Delivery

> Feature issue: #1219. This README is no longer updated; the feature's epics are listed by `nexus feature-issue epics --feature 1219`.

Run conformance, closure, and distillation against a merged pull request instead of a live branch, so the diff the distiller reads can't drift after merge.

## Epics

- **PR-Driven Post-Merge Flow for Analyze, Close, and Distill** — [#101](https://github.com/sameera/nexus/issues/101)
- **Live Acceptance Dry-Run of the PR Post-Merge Flow** — [#132](https://github.com/sameera/nexus/issues/132)
- **Tmp-First Analyze & Close Artifacts, with GitHub Fallback for Distill** — [#170](https://github.com/sameera/nexus/issues/170)
- **Configurable Worktree Location for the --pr Flow** — [#178](https://github.com/sameera/nexus/issues/178)
- **Complete, error-aware evidence from stories to pull requests for close** — [#827](https://github.com/sameera/nexus/issues/827)
- **Close an epic without a post-merge analyze run** — [#828](https://github.com/sameera/nexus/issues/828)
- **Analyze owns every judgment, and the engineer answers on the pull request** — [#829](https://github.com/sameera/nexus/issues/829)
- **Close becomes a deterministic subcommand** — [#830](https://github.com/sameera/nexus/issues/830)
- **Close the two low gaps analyze 0.91.0 left in its answer and registry reads** — [#875](https://github.com/sameera/nexus/issues/875)
- **Distill a Closed Epic with One Nexus Command** — [#909](https://github.com/sameera/nexus/issues/909)
- **The analyze verdict on a pull request shows what blocks and how to resolve it** — [#923](https://github.com/sameera/nexus/issues/923)
- **Distill and Clean Up by Epic Number** — [#952](https://github.com/sameera/nexus/issues/952)

## Live acceptance

The `--pr` mechanics are unit-tested against an injected command runner. These two documents are how
that logic is checked against real GitHub, and what the check found:

- [Live-acceptance record](live-acceptance-record.md) — what real GitHub did, per dated run, pinned
  to the toolchain commit it was observed against. **Start here.** The 2026-07-25 run measures range
  derivation read-only against this repo's own merged PRs; it needs no scratch repo and no extra
  credential scope.
- [Live-acceptance runbook](live-acceptance-runbook.md) — the scratch-repo dry-run, start to finish.
  Its executable half is `libs/pr-acceptance/src/cli.ts`, a maintainer-typed command outside the
  vendored component tree (decision record #277 — the harness gains no `nexus` verb). **No longer
  the required path** — retained as the controlled reproduction if something misbehaves on a real PR.
