---
title: "Asset Reference"
aliases: ["pinned asset reference", "asset path rewrite", "mockup link", "renderer address template", "declared asset path", "unrenderable name"]
touches: ["issue-asset-store", "mockup-renderer", "derived-filing-body", "clean-body-assertion"]
last_updated_by: "#1409"
status: active
verification: verified
---

# Asset Reference

An asset reference is what a filed issue holds in place of a local file path. Its form follows the file's type and whether the team configured a renderer, and nothing else. It always names the commit that published the file.

## How It Works

A picture is shown inline. An HTML page links to the renderer when one is configured, and to the page's source when none is. Every other file is a plain link.

The place of the path in the text decides how the reference is written. A link keeps its label and its title. A path that stands alone in prose becomes a link or a picture named after the file. Inside an HTML tag, or as the target of a reference definition, the path becomes the plain address, because Markdown does not work there. For a picture, that address serves the picture itself.

The renderer's address is a template with one slot. The published address goes into the slot unchanged. A page whose name holds a character that would break such an address is therefore refused at intake.

## Key Invariants

1. The store's visibility never selects the form of a reference.
2. A declared path is matched exactly and as a whole token. The same path in another spelling is left as written.
3. Only a picture becomes an inline image; an image link to any other file becomes a plain link.
4. A renderer template holds exactly one slot, and the published address is substituted unchanged.
5. An HTML file name with a hash, a question mark, a percent sign or a backslash is refused before any publish when a renderer is configured.
6. A filed reference is not changed when the renderer setting changes later.

## Integration Points

- [issue-asset-store](issue-asset-store.md) — publishes the file and supplies the pinned address this reference is made from.
- [mockup-renderer](mockup-renderer.md) — opens the address an HTML reference carries, and shows the page.
- [derived-filing-body](derived-filing-body.md) — the text in which each local path is replaced; the labelled draft keeps the paths.
- [clean-body-assertion](clean-body-assertion.md) — fails when a declared path is still in the text after the replacement, and uses the same match.

## Decision Log

### 2026-12-29 — #1409 — The form of a reference gets its own page

The store came back in #1409 with more rules for writing a reference than its page could hold, so these rules have their own page.

A path inside an HTML tag or a reference definition used to receive Markdown, which was filed as broken text. It now receives the plain address. Refuted alternative: refuse such drafts. It lost because an image tag is the only way to set a picture's width.

Names that would break the renderer's address are refused at intake. Refuted alternative: escape the address a second time. It lost because decision record #627 keeps the address unchanged, so a lead can test a template in a browser and paste it.
