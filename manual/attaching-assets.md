# Attach assets to filed issues

Use assets when a diagram, screen mockup, sketch or note makes an epic or its decision record easier to review. Nexus attaches each file to the issue as a GitHub **issue artifact**, after you approve the draft and the issue is filed. An HTML mockup opens as a page, not as source. Readers see an artifact with their own access to the issue.

## Before you start

Nothing to configure. You need a `gh` that has the `gh issue artifact` command (issue artifacts are in preview on GitHub). Nexus checks for it before drafting and stops if it is missing.

Supported files:

| Local file | Artifact it becomes |
| --- | --- |
| `.html`, `.htm` | HTML page |
| `.md`, `.markdown`, `.txt` | Markdown document |
| `.url` | Link |
| Image (`png`, `jpg`, `jpeg`, `gif`, `svg`, `webp`) or video (`mp4`, `mov`, `webm`) | Document named after the file, carrying it as an attachment |

Any other file type is refused before drafting.

## Add assets to an epic

Pass one or more local files with `--assets`. The flag may be repeated or take a comma-separated list.

```text
/nxs.epic Add saved-search sharing --assets assets/sharing-flow.png,assets/sharing-mockup.html
```

Nexus checks that each file exists, that no two files share a filename, and that each is a supported type. This check creates nothing.

In the generated draft, place each asset where it helps the reader. Use the local path exactly as you supplied it:

```markdown
![Sharing flow](assets/sharing-flow.png)

[Interactive sharing mockup](assets/sharing-mockup.html)
```

A reference in a story's section lands on that story's issue. A reference in an epic-level section lands on the epic issue.

## Add assets to a decision record

```text
/nxs.decision-record #123 --assets assets/architecture-options.png
```

A revision can carry new assets too:

```text
/nxs.decision-record #123 --revise --assets assets/revised-architecture.png
```

The asset illustrates the decision; it does not replace the written rationale. Assets are attached while the record is still open, before it can be approved.

## What happens after approval

1. Nexus files each issue with the local paths still in its body.
2. For each issue, `nexus assets attach` creates one artifact per file the body names.
3. It edits the body once, replacing each local path with the artifact's address. An inline image becomes a link to its artifact.

A file whose content changed later gets a new artifact, even with the same name. An earlier issue or superseded record keeps pointing at what its reviewers saw.

## Common problems

- **`artifacts-unavailable`** — upgrade `gh` to a version with `gh issue artifact`.
- **Missing asset or duplicate filename** — correct the path, or rename one of the files.
- **`unsupported-kind`** — convert the file to a supported type, for example export a PDF page as PNG.
- **Attach failed after filing** — the issue keeps its local paths. Fix the cause (usually GitHub access) and re-run the `nexus assets attach` command Nexus printed. Artifacts already created are reused, not duplicated.

## Upgrading from the asset store

Earlier versions published assets to an `asset-store` repository and served HTML through an `asset-renderer`. Both are gone. Remove `asset-store`, `asset-size-cap` and `asset-renderer` from `.nexus/config/settings.yml` and from a hub's `workspace.yml`. Nexus now refuses them as unknown keys. Issues filed earlier keep their links into the old store; Nexus does not rewrite them.
