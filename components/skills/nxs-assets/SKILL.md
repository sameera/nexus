---
name: nxs-assets
description: The issue-asset contract for filed issues — how a filing stage checks local files before drafting and, after filing, attaches them to the issue as GitHub's native issue artifacts through `nexus assets attach`, which swaps each local path in the body for the artifact's address. Load from /nxs.epic, /nxs.decision-record and /nxs.hld before handling assets.
---

# nxs-assets

How a filing stage carries a local file (a diagram, a screen mockup, a sketch, a Markdown page) onto
the issue it files. Load it from `/nxs.epic` and `/nxs.decision-record` before handling `--assets`,
and from `/nxs.hld` before publishing its page. No stage calls `gh issue artifact` itself.

## Purpose

GitHub attaches documents, HTML pages and links to an issue as **issue artifacts**
(`gh issue artifact`). An HTML artifact opens as a page, so a reviewer sees the mockup rather than
its markup, and an artifact is read with the reader's own access to the issue. Nexus uses these
directly. There is no store to configure and no renderer to host.

An artifact can only be created on an issue that already exists. So a stage files the issue with
each asset named by its local path, then attaches the assets, and `nexus assets attach` edits the
body once to replace each local path with the artifact's address.

| Local file | Artifact it becomes |
| ---------- | ------------------- |
| `.html`, `.htm` | an HTML page (`embedded_html`) |
| `.md`, `.markdown`, `.txt` | a Markdown document |
| `.url` | a link |
| an image (`png`, `jpg`, `jpeg`, `gif`, `svg`, `webp`) or a video (`mp4`, `mov`, `webm`) | a document named after the file, carrying it as an attachment |

Any other file type is refused at intake. An artifact page is not an image source, so an inline
image `![alt](path)` becomes the link `[alt](<artifact address>)`.

## Usage

```bash
# Intake, before a draft is written: every path exists, no two share a file name, each is a kind an
# artifact can carry, and gh offers `gh issue artifact`. Creates nothing.
nexus assets check --asset <path> [--asset <path> ...]
# {"state":"available","assets":[{"path":"assets/flow.png","filename":"flow.png","kind":"image"}]}

# After the issue is filed: one artifact per asset the issue's live body references, then one body edit.
nexus assets attach --issue <n> --asset <path> [--asset <path> ...] [--repo <owner/repo>]
# {"issue":"42","attached":[{"declared":"assets/flow.png","kind":"image","name":"flow.png","url":"https://github.com/acme/app/issues/42/artifacts/1"}],"unreferenced":[],"edited":true}
```

```bash
# One file onto an issue whose body must not change (the /nxs.hld page on a hashed record).
nexus assets add --issue <n> --file <path> [--repo <owner/repo>]
# {"declared":"<path>","kind":"document","name":"hld.md","url":"https://github.com/acme/app/issues/9/artifacts/4"}
```

Pass `--repo` whenever the issue lives in a repository other than the current checkout's (the
resolved epic, story or record repository).

## How a filing stage uses it

1. **Intake** (`check`), before drafting. A non-zero exit stops the run by name.
2. **Draft** with each asset named by its **local path, exactly as declared**, as a Markdown image
   or link target (`![the flow](assets/flow.png)`). Nothing is created.
3. **Digest** lists the files that will become artifacts and on which issue, so the lead approves
   knowing an artifact is visible to everyone who can read that issue.
4. **After approval**, file the issue as usual, with the local paths in its body. The clean-body
   assertion before filing does **not** pass `--asset-path`: the paths are expected there until step 5.
5. **Attach**, once per filed issue whose body names an asset:
   `nexus assets attach --issue <n> --asset <path> … [--repo <owner/repo>]`. It reads the live body,
   creates the artifacts, and edits the body, replacing every whole-token occurrence of each path. A declared asset
   the body never mentions is reported as `unreferenced` and not created.

A declared path is matched **exactly and as a whole token**, so a body's own repository-relative
paths are never touched.

## Exit codes and diagnostics

| Code | Meaning |
| ---- | ------- |
| 0    | Success. |
| 1    | A named problem on stderr: `assets missing-asset:`, `assets duplicate-filename:`, `assets unsupported-kind:` (intake stops, naming the paths), `assets artifacts-unavailable:` (gh has no `issue artifact` command — upgrade gh), or `assets github:` carrying GitHub's own error (the body was not edited). |
| 2    | Usage. |

## Rules the verb keeps

- Every artifact is created before the body is edited. A failure leaves the body exactly as filed,
  with its local paths, and says so. Re-running the same `attach` reuses the artifacts already made
  and finishes the edit — it never duplicates one.
- An existing artifact is reused only when its name **and content** match the local file (a picture
  is matched by the content hash its document carries). A revised file with the same name gets a
  new artifact, so a link in an earlier body keeps showing what its approver saw.
- One body edit per issue. The edit replaces only the declared paths.
- Nexus never deletes or edits an artifact. Issue artifacts are in preview in gh; a change in gh's
  output is GitHub's error, reported as such.
- No permission check of Nexus's own. A rejected create is GitHub's error, reported verbatim.
