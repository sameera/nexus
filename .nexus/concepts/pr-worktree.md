---
title: "PR Flow Worktree"
aliases: ["worktree base", "worktree location", "pr worktree", "worktree isolation", "configurable worktree path"]
touches: ["pr-driven-flow", "publishing-config-resolution", "verb-reachability", "fix-lane", "intake-lane", "multi-pr-close", "suite-run-environment"]
last_updated_by: "#1440"
status: active
verification: verified
---

# PR Flow Worktree

The pull-request post-merge flow runs its stages in an isolated worktree, not the lead's own checkout. Where worktrees are created is declared configuration through a publishing key. This key names a base directory, resolved through the same precedence chain every other publishing key uses. When nothing is declared, the base defaults to a system-temp location. An unusable base is refused with a named diagnostic before anything is created.

## How It Works

Conformance opens a detached worktree at the pull-request head. Closure opens one on a fresh distillation branch cut from the trunk, and distillation continues in it. Every opening path runs through one private step that resolves the base, runs the gate, and creates the directory. Both stages resolve identically within a run, so the gate cannot be bypassed.

The base comes from the shared publishing resolver, asked for that one key and anchored on the checkout's root. The checkout root is an operator-supplied directory, defaulting to the invoking one and normalized through the version-control system's own top-level answer before anything is selected. An empty answer means undeclared and takes the built-in temp-derived base. If the resolver fails, the run stops instead of silently writing a commit-bearing checkout into the very directory the operator had configured away from. A declared value is trimmed, unquoted, home-expanded, and made absolute against the repo root.

A per-checkout segment is appended underneath. Reuse is path-based. Removal is force-and-prune, run from the checkout the operator pointed to.

## Key Invariants

1. A checkout declaring nothing resolves the same base as before the key existed, character for character.
2. The base is obtained only through the resolver seam. This code never parses settings or the manifest itself.
3. The base is resolved from the operator-pointed checkout's root, never from pull-request content. A fork head must not choose where a checkout is written. The root is itself normalized through git's own top-level answer before it is trusted.
4. Every stage of one run resolves the same base, so one declaration serves conformance, closure, and distillation.
5. A per-checkout segment sits under every base, so two checkouts sharing one cannot collide.
6. Nothing is created until the base passes the gate. A refused base leaves the checkout as it was found.
7. A base inside the working tree is allowed only when git reports it ignored. An unanswerable query counts as not ignored.

## Integration Points

- [pr-driven-flow](pr-driven-flow.md) — the flow whose stages run in these worktrees; it owns the stage shape and the stamped range, this page where the worktree lives.
- [publishing-config-resolution](publishing-config-resolution.md) — supplies the base as one more declared key.
- [verb-reachability](verb-reachability.md) — this capability is now also reachable as a verb on the shared executable, held to byte-identical output and matching spawned-process arguments against its script form.
- [fix-lane](fix-lane.md) — takes the merge-safe range through a read that resolves it without creating a worktree.
- [intake-lane](intake-lane.md) — takes the merge-safe range through the same worktree-free read the fix lane uses.
- [multi-pr-close](multi-pr-close.md) — opens one worktree for the whole epic, after every gate and every range derivation has passed, never one per pull request.
- [suite-run-environment](suite-run-environment.md) — makes each suite run's temporary folder under the base this page resolves, apart from every worktree.

## Decision Log

### 2026-08-01 — #178 — Split from pr-driven-flow; the worktree base becomes declared configuration

The worktree location split out of the flow page because it is loadable on its own: where a heavyweight, commit-bearing checkout lands is an operator's question, answerable without the stage shape or the range rules the flow page keeps. It split now because the location stopped being a hidden temp-derived constant and became a declared key of the existing publishing block — which is what buys it the precedence chain, the hub layer, the resolver seam already built and tested, rather than a second configuration surface. Membership in that block also fixes the shape of the value: the key names a base, and the per-checkout segment is appended unconditionally underneath it, which is what makes the undeclared path byte-identical to the former constant and makes per-repo isolation unconditional instead of a rule the operator must know. The safety gate sits in the library ahead of any creation because closure commits from inside its worktree, so a non-ignored in-repo base would sweep a full second checkout into the repo's own index — and git will happily create such a worktree, so there is no later failure to interpret. Refuted alternative: a dedicated non-publishing section for local filesystem concerns, which reads better on the label and would age better if more machine-local settings arrive — it loses because it would need its own precedence chain and its own hub layer to satisfy the workspace case, the bulk of the cost, bought for naming aesthetics on a single key.

### 2026-08-23 — #247 — Reciprocal link from verb-reachability

Mechanical reciprocity fan-out: the verb-reachability page names this worktree-management capability as one of the ten now reachable as a verb on the shared executable, held to byte-identical output and matching spawned-process arguments against its script form.

### 2026-08-25 — #248 — Every subcommand takes the checkout root as an explicit argument, normalized through git before use

This capability now accepts its checkout root the same way every other repository-bound capability does — an explicit argument defaulting to the invoking directory — rather than reading the process's own working directory directly. Because this is the one capability that also chooses where a heavyweight, commit-bearing worktree gets created, the passed value is normalized through git's own top-level answer for that directory before it selects a role resolver or a base directory, so an operator-supplied path one level too deep, or a symlink, cannot become a new way to point the flow at an arbitrary directory. Existing invocations that pass nothing are unaffected: the default remains the invoking checkout.

### 2026-09-05 — #263 — Reciprocal link from fix-lane

A caller appeared that needs the merge-safe range and nothing else, so the range is now reachable without the worktree the other callers open. The derivation is the same one, reached through a read rather than as a side effect of a checkout; where worktrees are created, and the gate on it, are untouched.

### 2026-09-08 — #483 — Reciprocal link from intake-lane

Mechanical reciprocity fan-out: a second caller reads the merge-safe range through the same worktree-free path the fix lane already uses; nothing here changed to serve it.

### 2026-09-10 — #213 — Reciprocal link from multi-pr-close

Close over several pull requests opens one of these worktrees for the whole epic, so the edge is recorded on both pages.

### 2026-12-10 — #1141 — The range read follows a member's pull request from the hub

The fix and intake lanes run from the hub, but in a workspace almost every pull request they record lives in a member repository. The range read took only a bare number and read it in the checkout it ran in. From the hub, that number named the hub's own pull request, so the read found nothing or the wrong one. Inside the member, the role gate refused. Leads had to work out the range by hand and pass it in. The range read now also takes a qualified reference or a pull-request link. A reference that names a declared member is read in that member's checkout, which is found through the same workspace lookup conformance already uses. The read reports that checkout, because the hub holds none of the member's commits and the lanes must run their checks there. Running inside a member checkout still refuses. The list of several pull requests that close uses still takes bare numbers, because close never crosses repositories.

### 2027-01-01 — #1440 — Reciprocal link from suite-run-environment

Mechanical reciprocity fan-out: suite runs now make their temporary folders under the resolved base, in a folder no worktree name can collide with. Where worktrees are created, and the gate on it, did not change.
