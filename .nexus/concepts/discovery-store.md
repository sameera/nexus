---
title: "Discovery Store"
aliases: ["discovery store", "discovery folder", "resolved-decisions index", "discovery document"]
touches: ["pre-epic-discovery"]
last_updated_by: "#1111"
status: active
verification: verified
---

# Discovery Store

The discovery store is the committed folder that holds one discovery: a discovery document plus one file per decision ticket. It sits outside the queue, so no stage that scans the queue reaches it. Because it is committed, a discovery is shared by ordinary version-control operations.

## How It Works

Each discovery has its own folder. The discovery document carries the destination, the not-yet-specified and out-of-scope sections, and an index with one gist line per resolved ticket. Each ticket file carries its question, its state, the tickets it waits on and the tickets it came from. Any clone can work the folder, with no review gate and no rule about who may work it. The drain and every other stage that derives a diff withhold the folder, so in-flight reasoning never reaches a gate or the concept store as shipped behaviour.

## Key Invariants

1. The store is a committed folder outside the queue, so no stage that scans the queue can reach it, and the drain excludes it from the diff it distills from.
2. The resolved-decisions index is append-only and order-insensitive, and stays reconstructible from the ticket files.

## Integration Points

- [pre-epic-discovery](pre-epic-discovery.md) — the stage whose sessions read and write this folder.

## Decision Log

### 2026-12-03 — #1111 — split from pre-epic-discovery

The pre-epic-discovery page passed its word cap when the resume flow and the one-decision rule grew to cover picking by number and early-end rulings. The store's placement, sharing and index rules load on their own, for a reader asking where a discovery lives rather than how a session runs, so they moved here unchanged. The drawing added by the same change reads this folder, and ticket files now carry the tickets each came from.
