---
title: "Nexus Setup CLI"
aliases: ["nexus cli", "nexus install", "nexus uninstall", "migrate-components", "nexus deploy", "component-deploy primitive", "workspace init", "workspace add-repo", "workspace writer"]
touches: ["workspace-resolution", "portable-tooling", "publishing-config-resolution", "verb-reachability", "environment-guard", "install-location", "component-mirror", "release-template-lookup", "update-notice"]
last_updated_by: "#1085"
status: active
verification: verified
---

# Nexus Setup CLI

The Nexus Setup CLI is the portable `nexus` command owning Nexus's *structural* half: placing a component set onto an account, and declaring or growing a multi-repo workspace. It is the counterpart to the judgment-owning setup interview, which runs it: one owns placement and files, the other stack docs, standards, and product context.

## How It Works

A single entrypoint exposes its verbs over two capabilities it never duplicates: the workspace resolver (the sole authority on workspace shape) and one component-deploy primitive (the sole component installer). Three verbs place, empty, and migrate a component set through that one mirror. `init` declares a workspace only — the human designates a hub and members from the discovered sibling checkouts, and nothing is deployed into any of them; its output names the account-scoped install instead, and names the migration verb for a repository still carrying a committed set. `add-repo` adds one member. The repository-targeted deploy verb still works, and its own usage text states that a per-repository set is no longer the supported arrangement. The rest are read-outs over resolver-owned values: workspace status, the resolved docs root, a release template's location, and the hub's publishing defaults, that last emitted as machine-readable output for a consumer in another language.

Deploy is an overwrite-to-match mirror over an explicit managed set: it refreshes managed files and drops retired ones, converging to an identical set on re-run, and never touches user-owned files. Every workspace-writing verb renders a candidate, runs it back through the resolver, and writes only if resolution accepts it unchanged — so the resolver, not the CLI, judges every artifact.

## Key Invariants

1. ~~One component-deploy primitive is the sole component installer; the legacy update script is retired.~~ One mirror is the sole component installer, and a component set is placed once per account rather than once per repository.
2. Deploy is idempotent: re-running converges the managed component set and never touches user-owned files.
3. Every workspace-writing verb re-resolves its own output and writes nothing unless hub and member resolution agree.
4. The CLI never re-declares workspace shape or collision logic — it takes both from the resolver.
5. `add-repo` mutates exactly two files: the hub manifest and the new member's pointer, preserving existing entries.
6. `status` is strictly read-only and reports single-repo mode rather than failing.
7. The CLI writes only structure and components; the setup interview writes only per-repo judgment.

## Integration Points

- [workspace-resolution](workspace-resolution.md) — writes the manifest and pointer artifacts this resolver reads, re-resolving its output for parity and delegating every collision to it.
- [portable-tooling](portable-tooling.md) — ships as a vendored entrypoint on this distributable, its component payload staged in the same release.
- [publishing-config-resolution](publishing-config-resolution.md) — a read-out here is the seam that resolver reads its hub-defaults layer across.
- [verb-reachability](verb-reachability.md) — the shared registry this CLI's deploy and workspace verbs are dispatched from, now also hosting the newly reachable capabilities.
- [environment-guard](environment-guard.md) — counts the component sets this CLI owns, by its own namespace predicate, and reports a duplicate this CLI resolves.
- [install-location](install-location.md) — the account-scoped destination this CLI's install and removal verbs act on, replacing per-repository placement.
- [component-mirror](component-mirror.md) — the one operation behind every one of this CLI's component verbs, install, removal and migration alike.
- [release-template-lookup](release-template-lookup.md) — hosts the lookup verb stages ask for a template, and keeps the retired seeding verb as a refusal naming it.
- [update-notice](update-notice.md) — names this CLI's install verb as the second update step, after the package itself is updated.

## Decision Log

### 2026-07-16 — #60 — One structure-owning CLI, thin over the resolver and one deploy primitive

Getting Nexus into a repo or workspace is deterministic structural work, distinct from the judgment the setup interview owns, so it belongs in a single portable command rather than a manual shell script. The CLI is a thin writer/orchestrator: it takes workspace shape and the collision rules from the resolver and installs components through one deploy primitive, so there is never a second definition of either. Deploy is an overwrite-to-match mirror over an explicit managed set rather than a merge. Refuted alternative: merge/patch semantics that preserve local edits inside managed component files — viable, but it makes refresh nondeterministic and reintroduces the OS-specific fragility the retired shell script had, and no requirement asks for it.

### 2026-07-24 — #121 — A read-out verb carries hub publishing defaults across the language boundary

The workspace manifest is owned by the resolver this CLI is thin over, so the publishing resolver — written in a different language — must not parse that manifest itself; doing so would create the second shape authority the single-authority invariant forbids, and a second parser to drift. A dedicated read-out emitting machine-readable output is the seam instead, resolving from any checkout so a member reaches its hub's defaults exactly as the hub does. It degrades rather than crashes: a checkout with no workspace prints an empty result, and a resolution failure prints the empty result on the success channel and the diagnostic separately, so a caller reading only the former treats an unresolved workspace as "no defaults" instead of failing the issue it was filing. Refuted alternative: extend the existing status read-out to also carry the defaults as a parseable field — one fewer verb, but it turns a human-facing render into a machine contract another language couples to, the same objection that gave the docs root its own single-purpose read-out.

### 2026-08-23 — #247 — Dispatch unifies onto the shared verb registry; the workspace status diagnostic stream is fixed

This CLI's own verbs — deploy, and every workspace verb — now dispatch from the same declarative verb registry that also hosts the newly reachable capabilities, rather than a dispatcher of their own: the usage text for every verb, this CLI's included, is composed from one shared object. Auditing the two capabilities the epic assumed needed no work surfaced a real divergence: the workspace status read-out sent its failure diagnostic to standard output in script form and to standard error in its already-shipped verb form, while a component body already named both forms as interchangeable alternatives. Standard error is correct for a failure diagnostic, so the script form was aligned to the verb form rather than the reverse. Refuted alternative: leave the two forms as believed-equivalent and take the epic's claim they need no work at face value — rejected because the parity gate that exists to catch exactly this class of defect found it live in a component body naming both forms as interchangeable today.

### 2026-08-26 — #251 — Reciprocal link from environment-guard

A second installed component set on one account is now detected and reported by the environment guard, using the same namespace predicate this CLI owns its files by; resolving one stays this CLI's job. Recorded here as the reciprocal edge.

### 2026-08-27 — #253 — Workspace initialisation loses its component fan-out entirely

The fan-out seam was removed rather than made a no-op: its injection point, its confirmation prompt and its success line all went, and the payload argument that configured it went with them. Keeping a no-op would preserve a hook whose only purpose was the behaviour being deleted, and would leave the prompt and output free to keep describing a deploy that does not happen — an initialisation reporting components deployed into every repository while deploying nothing is worse than either honest state. The verb now names the account-scoped install and, for a repository still carrying a committed set, the migration verb. Refuted: keep the seam and pass a no-op for compatibility, which loses because the caller population is one — the same argument that settled the seam itself.

### 2026-08-28 — #258 — A repo-bound verb joins an otherwise account- and workspace-scoped CLI

Placing the templates a project's stages read is structural work, so it belongs here — but it is the first verb whose target is one repository rather than the account or the workspace, and the summary said so only after being rewritten. Folding it into the account-scoped placement was refuted: that placement writes once per account at a location no repository owns, so it would have to guess which repository to seed. The judgment-owning setup interview now runs this verb rather than seeding the templates itself, which keeps the split intact — this CLI still writes only structure, the interview still writes only per-repo judgment — and makes the interview's own statement that it does not seed them true again by naming the step that does. Recorded here as the reciprocal edge to the seeding concept.

### 2026-11-14 — #1028 — Template seeding retired; the CLI gains a template lookup and writes into no repository

The stages now read their templates from the installed release, so the one repo-bound verb this CLI had lost its purpose. It is not deleted. It keeps its name and refuses: with or without arguments it writes nothing, says where templates come from now, and exits non-zero, following the precedent of earlier retired verbs. An unknown verb would read as a broken install, and a verb that exits zero would tell a script that a step which does nothing is still required. A new lookup verb prints where the installed release keeps a named template, and like the other read-outs it changes nothing. Refuted: a refusal that exits zero, which keeps old scripts working but hides from them that the step no longer does anything.

### 2026-12-12 — #1162 — Reciprocal link from update-notice

Mechanical reciprocity fan-out: the update notice tells the user to run the install verb after updating the package.

### 2026-12-24 — #1085 — The link to portable-tooling no longer names the removed fingerprint pin

The fingerprint pin was removed because nothing built is committed and packing rebuilds first. This page's link to portable-tooling still named it, so that link is corrected. Nothing else this page asserts has changed.
