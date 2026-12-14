---
title: "Distillation PR Riders"
aliases: ["distillation pull request riders", "what else the distillation pull request carries", "close artifacts on the distill branch"]
touches: ["distillation-pr", "taxonomy-filing-gate", "drift-advisory", "pr-driven-flow", "landed-change-record"]
last_updated_by: "#1192"
status: active
verification: verified
---

# Distillation PR Riders

The distillation pull request carries more than concept pages. Each addition gets the same review and the same merge as the pages.

## How It Works

Three later additions ride this same PR: a domain or subdomain the taxonomy filing gate coined, authored beside its motivating page; the drift advisory's findings printed into the PR body; and, where features are kept in the docs tree, one line on the feature page for each fix or intake change that names an existing feature.

In the post-merge pull-request flow the closure prepares this branch and distillation continues on it, so the close artifacts ride this reviewed write too.

## Key Invariants

1. An addition rides the one reviewed write and never opens a pull request of its own.
2. A feature page gains its line only through this pull request.

## Integration Points

- [distillation-pr](distillation-pr.md) — the reviewed write these additions ride.
- [taxonomy-filing-gate](taxonomy-filing-gate.md) — an approved domain or subdomain is authored onto this pull request, beside its motivating page.
- [drift-advisory](drift-advisory.md) — its findings are written into this pull request's body for the reviewer.
- [pr-driven-flow](pr-driven-flow.md) — the post-merge flow whose closure prepares this branch for distillation to continue on and open.
- [landed-change-record](landed-change-record.md) — its page line rides this pull request, and its issue comments wait until the request opens.

## Decision Log

### 2026-12-14 — #1192 — Split from distillation-pr, adding the feature-page line

Split from distillation-pr, which went over its word cap. A change line on a feature page is a tracked change, so it gets the same review and merge as the concept pages. The description also lists where each change will be recorded, including each feature issue due a comment. This costs a file outside the concept store, and unlike the earlier additions it needs a new command. Refuted alternative: write nothing and list landed changes on request. It stores no second copy that can go stale, but the entry is deleted after the drain, so nothing would be left to list from.
