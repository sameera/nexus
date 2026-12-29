---
name: nxs-assets
description: The durable asset store contract for filed issues — where a team declares it, how a filing stage publishes a local file into it through `nexus assets publish`, and the pinned reference it gets back. Load from /nxs.epic, /nxs.decision-record and /nxs.hld before handling assets.
---

# nxs-assets

The durable asset store for filed issues: where a team declares it, how a filing stage
publishes a local file into it, and what the pinned reference it gets back looks like — including the
renderer an HTML mockup is referenced through. Load it from
`/nxs.epic` and `/nxs.decision-record` before handling `--assets`; neither stage addresses the store
itself.

## Purpose

Nexus files issues from the command line, and GitHub offers no way to attach a file to an issue from
there. The store is one repository, or one unprotected branch of one, that every member can write to.
A stage publishes each referenced local file there **after approval** and replaces the local path in
the body with a reference pinned to the commit the publish created. An image shows inline; an HTML
page is referenced through the team's configured renderer, so a reviewer opens the mockup rather
than its markup; every other file is a link at that commit. A later upload to the same path makes a
new commit and never changes what an earlier issue shows, so file names need no coordination across
epics and the store is never deleted from.

A repository's older issues may link to GitHub issue artifacts instead, from releases 1.29 to 1.63.
Those links keep working and no stage rewrites them.

## Configuration

All three keys live in the `github:` block of `.nexus/config/settings.yml` — the same block as
`issues-repo` — so they ride the same precedence chain and the same hub layer. A hub may declare any
of them in its `workspace.yml` `github:` defaults; a member that declares none inherits them.

```yaml
github:
    asset-store: acme/assets            # or acme/assets@media to write to a named branch
    asset-size-cap: 5242880             # bytes, per file; this is the default
    asset-renderer: "https://preview.example.com/?url={url}"   # HTML mockups; no default
```

- `asset-store` — `owner/repo` or `owner/repo@branch`. **No default.** A repository that declares
  none at any layer has assets **unsupported**: the stage says so once on the console and files the
  same issue bodies it filed before, with no failure. Nexus never falls back to the issues repository,
  because writing files into a repository nobody nominated is a side effect the team never asked for.
- `asset-size-cap` — the per-file cap, checked against the local file **before any request**. A team
  property, not an invocation flag, so one lead cannot push a large binary into a store the team can
  never prune. Default 5 MB.
- `asset-renderer` — the address template an **HTML** asset's reference is built from. **No default.**
  It must be an absolute `http`/`https` address carrying exactly one `{url}` slot; the asset's
  commit-pinned address is substituted into that slot **verbatim**, neither escaped nor
  percent-encoded, so a template a lead verified in a browser is the value they paste here. A
  declared value that is not an absolute web address, or that carries no slot or more than one, **stops the run at
  intake** (`assets malformed-renderer:`), before any draft exists. A repository that declares none
  files the plain link it files today. The choice between the two forms turns on this key alone and
  never on the store's visibility — a renderer must be able to read the store, so a private store
  needs a renderer that reads it as the reader.

## Usage

```bash
# The one resolution step. Prints one of two JSON shapes, or stops on a malformed value.
nexus assets resolve [--root <dir>]
# {"state":"declared","repo":"acme/assets","branch":null}
# {"state":"unsupported"}

# One file in, one reference out. Writes features/<slug>/<filename> in the store through GitHub's
# file-contents endpoint — no clone, no worktree — and prints the address pinned to the new commit.
nexus assets publish --file <local-path> --feature <slug> [--root <dir>] [--json]
# https://github.com/acme/assets/blob/<commit>/features/<slug>/<filename>
# https://preview.example.com/?url=https://github.com/acme/assets/blob/<commit>/features/<slug>/mock.html
```

`--json` prints `{ path, commit, url, filename, kind, markdown }` instead of the bare address.

```bash
# Intake, before a draft is written: every path exists, no two share a file name, the store
# resolves and its visibility is read once. Publishes nothing.
nexus assets check --asset <path> [--asset <path> ...] [--root <dir>]
# {"state":"declared","repo":"acme/assets","branch":null,"visibility":"private","renderer":null,"assets":[{"path":"assets/flow.png","filename":"flow.png","kind":"image"}]}
# {"state":"unsupported","renderer":null,"assets":[...]}   ← no store: the stage drafts without asset references

# After approval, on the derived filing body: publish every asset a body references, in declared
# order, and replace each local path with the reference its reader renders.
nexus assets rewrite --body <file> [--body <file> ...] --asset <path> [--asset <path> ...] --feature <slug> [--root <dir>]
# {"published":[{"declared":"assets/flow.png","kind":"image","path":"features/<slug>/flow.png","commit":"<sha>","url":"..."}],"unreferenced":[],"rewritten":["<file>"]}

# The clean-body assertion, given this run's declared paths — a survivor fails the run.
nexus razor-check --draft <file> --assert-clean --asset-path <path> [--asset-path <path> ...]
```

## How a filing stage uses it

1. **Intake** (`check`), before drafting. A non-zero exit stops the run by name. `unsupported` is
   said once on the console and the run continues with no asset references at all.
2. **Draft** with each asset named by its **local path, exactly as declared**, as a Markdown image
   or link target (`![the flow](assets/flow.png)`). Nothing is published.
3. **Digest** names the store, its visibility and the `renderer` the intake answer carried, so the
   lead reads **before approving** which form HTML references will take: the renderer's address when
   `renderer` is a template, the plain link when it is `null`. A filed reference is frozen, so a
   lead who wanted the other form aborts here, configures and re-runs. A public store under a
   private issues repository is a warning the lead decides on, never a refusal — and so is a
   **private store with a renderer configured**, which only a renderer that reads it as the reader
   can serve.
4. **After approval**, on the derived filing body and before the clean-body assertion: `rewrite`,
   then `razor-check --assert-clean --asset-path …`. `/nxs.decision-record` calls both. For
   `/nxs.epic`, `nexus epic-file` does the same work itself, so that stage calls neither: it refuses
   a draft whose rewritten bodies would still hold a declared path before it publishes anything, and
   it records each published file, so a repeated call publishes only what is missing or edited. A run that published an HTML asset states on
   the console which form it filed — `assets renderer:` naming the template, or `assets
   renderer-absent:` saying the plain link was filed. The fallback is never silent, and a run that
   published no HTML asset says nothing about renderers. Every asset is published before the first issue
   is created or edited; a revise at the gate leaves the store untouched.

A declared path is matched **exactly and as a whole token** in both the rewrite and the assertion,
so a body's own repository-relative paths are never findings, and the published address of
`assets/flow.png` under a feature named `issue-assets` is not mistaken for the local path. A dot that
ends a sentence is not part of the path. Inside an HTML tag (`<img src="assets/flow.png">`) and as the
target of a reference definition (`[f]: assets/flow.png`) the path becomes the plain address. A link keeps its label and its title; an inline image of a
file that is no picture becomes a link. Link the path alone: a path followed by a fragment or a query
(`mock.html#login`) is not replaced inside a link, and the assertion then stops the run.

## Exit codes and diagnostics

| Code | Meaning |
| ---- | ------- |
| 0    | Success. |
| 1    | A named problem, on stderr: `assets unsupported:` (no store declared — nothing written), `assets malformed-store:` / `assets malformed-size-cap:` / `assets malformed-renderer:` (the key and the value, named), `assets missing-asset:` / `assets duplicate-filename:` (the intake stops, naming the paths), `assets unrenderable-name:` (a renderer is configured and an HTML file's name holds `#`, `?`, `%` or a backslash, which its address cannot carry), `assets store-unreadable:` (GitHub cannot read the store), `assets oversize:` (the file's size and the cap — nothing sent), `assets missing-file:`, `assets unreadable-body:`, or `assets github:` / `assets publish:` carrying GitHub's own error verbatim. |
| 2    | Usage. |

## Rules the verb keeps

- Nothing is ever deleted from or force-overwritten in the store. A re-publish to an existing path
  is an update commit carrying the existing blob's sha; the earlier commit still resolves.
- The reference names the **commit** the publish created, never a branch — inside the renderer's
  address as much as in a plain link.
- A reference is frozen when the issue is filed. Changing `asset-renderer` affects only the issues
  filed afterwards; no stage rewrites a body already filed.
- The choice between the renderer's address and the plain link turns on whether a renderer is
  configured, and never on the store's visibility. Visibility feeds the approval digest and nothing
  else.
- Only the pinned public address is ever substituted into the template — never a credential, a token,
  or an expiring raw address.
- One commit per file, in the order the caller publishes them. A partial failure leaves earlier files
  published and harmless; a re-run republishes cleanly.
- No permission or access check of Nexus's own. A rejected write is GitHub's error, reported as such.
