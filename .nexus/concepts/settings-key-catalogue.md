---
title: "Settings Key Catalogue"
aliases: ["key catalogue", "github-block key catalogue", "the key map", "one declaration per key", "derived inverse", "catalogue membership"]
touches: ["publishing-config-resolution", "config-write-back", "hub-settings-layer", "harness-model-selection", "issue-asset-store"]
last_updated_by: "#1409"
status: active
verification: verified
---

# Settings Key Catalogue

One table declares every settings key exactly once: the name it is written under, the name the resolver carries it under, and the built-in it falls back to. Every derivation reads that one table, so adding a key there makes it readable from settings, layerable from the hub, resolvable by name and writable by the settings writer, with no second edit inside the resolver.

## How It Works

The predecessor kept a read map and, beside it, a hand-written inverse for the writer. The inverse had already drifted — missing every key added since it was written — so a key could be resolvable by a consumer and silently unwritable by the producer meant to seed it. Enumerating the keys again in the reader had the same failure shape: a key readable by a resolver but never populated, losing a declared value to a built-in with no signal.

One declaration removes the class. Four things derive from it: the settings reader, the workspace-defaults normalizer, the argument that names a key on the command line, and the writer's translation back to written names. The inverse is derived, never maintained.

Membership is the lookup itself, never a comparison of a key's two spellings. A row whose two names happen to coincide is as declared as any other, and testing whether they differ silently drops exactly those rows from whichever derivation does it.

Keys carrying a built-in the general precedence path does not know about are rows in the same table rather than a branch chain in the command layer.

## Key Invariants

1. Every key is declared exactly once, carrying its written name, the resolver's name for it, and its built-in where it has one.
2. Adding a key to the catalogue makes it readable, layerable unless marked repository-specific, resolvable by name and writable, with no second edit inside the resolver.
3. The translation back to written names is derived, never hand-maintained.
4. Membership is decided by lookup, never by comparing a key's two spellings; a row whose spellings coincide is as declared as any other.
5. A key without a built-in resolves to nothing rather than an invented value, which is how an absent target keeps meaning the current repository.
6. A specific key names the general key it falls back to in the table itself, so the fallback is data rather than a branch.

## Integration Points

- [publishing-config-resolution](publishing-config-resolution.md) — the precedence chain this catalogue supplies keys and built-ins to; that concept owns what a key resolves to, this one which keys exist at all.
- [config-write-back](config-write-back.md) — its two producers write through this catalogue's derived inverse, so a key they can resolve is a key they can seed.
- [hub-settings-layer](hub-settings-layer.md) — drops every row marked repository-specific, so the test command never crosses from the hub.
- [harness-model-selection](harness-model-selection.md) — the four model keys, the first rows that live in a section other than the publishing block.
- [issue-asset-store](issue-asset-store.md) — three rows: the store and the renderer address, declared with no built-in, and the size cap, which has one.

## Decision Log

### 2026-08-28 — #351 — One catalogue is the schema, split out from the resolution chain

Split from publishing-config-resolution, whose own content had reached its cap: which keys exist is loadable on its own, separately from what any given key resolves to. The catalogue became the single schema declaration during the port because the predecessor's hand-written inverse had already drifted and was missing every key added since it was written; deriving the inverse makes "a key added once is honoured end to end" a structural property rather than a test result. A late fix made membership the catalogue lookup rather than a spelling comparison, which had been silently dropping the two rows whose names coincide out of the workspace-defaults layer — caught by the conformance pass rather than by a test, because the tests asserted the layer and not its coverage of the catalogue. **Refuted alternative:** transliterate the existing shape — one read map, a separate hand-written inverse, and the per-key branch chain — the most literal reading of a behaviour-preserving port, but it carries a known drift across the boundary.

### 2026-09-13 — #594 — Reciprocal link from issue-asset-store

The asset store declares an interaction with this concept, so the edge is mirrored here. No behaviour of this concept changed; follow the link for what the store does.

### 2026-11-07 — #1001 — A row can be marked repository-specific

A member now takes publishing keys from the hub's own settings, and the test command must never cross, because it describes one code repository. The test command's row now carries a repository-specific mark, and the hub layer drops every marked row. The catalogue stays the single place a key's properties are declared. **Refuted alternative:** hard-code the test command's exclusion inside the hub layer. It works for one key, but it puts a second statement of a key's properties outside this table.

### 2026-11-22 — #1041 — Let a row name the settings section it lives in

The four harness model keys live in a section named for each harness, not in the publishing block, so the summary no longer says every key is a publishing key. A row now records its section, so the same one table still drives reading, layering, lookup and writing, and no second list of model keys exists. A declared empty model value is kept rather than dropped, so the implement command can refuse it and name its layer. Refuted alternative: a separate model-key table beside this one. It would keep publishing rows untouched. It lost because the hub layer, the name lookup and the writer would each need a second derivation, the drift this table exists to prevent.

### 2026-12-11 — #1149 — Reciprocal link removed: issue-asset-store retired

Mechanical reciprocity fan-out: the asset store is retired and its settings keys are removed, so the edge is removed here. A leftover key now fails as an unknown key. Nothing else about this concept changed.

### 2026-12-29 — #1409 — Reciprocal link from issue-asset-store

Mechanical reciprocity fan-out: three rows are declared again, so a settings file that names them is valid. The store and the renderer address have no built-in, and the size cap has one. Nothing else about this concept changed.
