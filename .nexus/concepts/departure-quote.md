---
title: "Departure Quote"
aliases: ["quoted rule", "BREAKS", "DEPARTS FROM", "asked-for departure", "askedBy", "Decide line", "criterion that asked for it"]
touches: ["verdict-layout", "pr-verdict-answers", "implement-fix-round", "reading-list", "criterion-id"]
last_updated_by: "#1352"
status: active
verification: verified
---

# Departure Quote

An open departure in the analyze verdict quotes the rule it departs from. When an acceptance criterion asked for the change, it quotes that criterion too. The model only names the rule and the criterion, and the toolkit copies their text from the source.

## How It Works

The rule's text comes from the concept page as it stood before the change, or from the decision record. A decision is quoted by its title. The criterion's text comes from its story issue as it is now.

The model names a criterion only when that criterion requires the departure, so that undoing the departure would break it. The rule and the criterion then disagree, and no code change settles that. The item shows the lead's choice in place of a fix: accept the departure and update the rule, or keep the rule and change the criterion and the code.

An answer-recording run on an unchanged head carries both quotes forward without reading them again.

## Key Invariants

1. The model names a rule or a criterion and never supplies its text.
2. The verdict is not published when a departure judged in this run names an invariant missing from the checked list, or a criterion that is not live in a story the pull request covers.
3. A guarantee or decision that cannot be matched in the record is shown without a quote and refuses nothing.
4. A departure from an invariant or a guarantee is labelled BREAKS, and any other is labelled DEPARTS FROM.
5. A quoted invariant links to its page at the commit it was checked at. A checkout with no hosted repository gives no link.
6. An item carried from an earlier verdict is never refused for a missing quote.

## Integration Points

- [verdict-layout](verdict-layout.md) — sets where the label, the two quotes and the choice appear in an open item.
- [pr-verdict-answers](pr-verdict-answers.md) — carries the quotes with each numbered item, and takes the lead's acceptance of a departure.
- [implement-fix-round](implement-fix-round.md) — gets both quotes with each departure on its work list.
- [reading-list](reading-list.md) — supplies the checked invariants, with their text and page links, that a departure can quote.
- [criterion-id](criterion-id.md) — the name a departure gives for the criterion that asked for it.

## Decision Log

### 2026-12-24 — #1352 — A departure shows its rule and the criterion that asked for it

The verdict named a broken rule only by number, so the lead had to open the concept page to learn what was broken. It also did not say when a criterion had asked for the change. The toolkit copies the text so that the lead decides on the rule as written, never on a model's paraphrase. A name that matches no listed invariant or no live criterion stops publishing, because showing it without its text would hide the mistake. Only a story the pull request covers can have asked for what it does. When the rule and a criterion disagree, a fix would be the wrong thing to show, so the item states the choice. The link shows the page as it was checked, because a pull request that edits a page must not change what it is checked against. How well the model picks the criterion was not tested in a live analyze run when this shipped.
