---
title: "Resolver Skill Gate"
aliases: ["epic-resolve skill scan", "resolver-skill mention scan", "no component names the resolver skill", "epic-resolve usage note"]
touches: ["component-invocation-gate", "issue-sourced-planning"]
last_updated_by: "#1099"
status: active
verification: verified
---

# Resolver Skill Gate

No shipped command, skill or implement prompt may name the epic-resolve skill. Every place that resolves an epic names the resolver command instead. A source-repository test fails when a component names the skill, and it names the component, the line and the fix.

## How It Works

Resolving an epic is a deterministic command, so loading the skill to do it puts the skill's text into a model session for nothing. The gate reads every line of every shipped component body, prose included, and matches the skill's name as a whole token. A prose mention fails as surely as an invocation, because it still sends a reader to the skill. The skill's own folder is exempt, since its usage note names itself. The skill still ships, cut down to the command's usage, its output and its exit codes. The resolver's design rationale lives in the repository's documentation for issue-sourced planning.

## Key Invariants

1. No shipped component outside the skill's own folder names the epic-resolve skill, in a code span or in prose.
2. Every failure names the component, its line, and the command to name instead.
3. The shipped skill holds only the command's usage, its output and its exit codes.

## Integration Points

- [component-invocation-gate](component-invocation-gate.md) — this gate extends that scan to a mention it cannot see, since that scan reads code spans only.
- [issue-sourced-planning](issue-sourced-planning.md) — the resolver whose command every component names instead of its skill.

## Decision Log

### 2026-11-29 — #1099 — Block every mention of the resolver skill, and shrink the skill to a usage note

The implement prompts still asked the agent to load the epic-resolve skill, and it was 13% of measured usage, loaded into long sessions on the most expensive model. The stage commands already call the resolver command, so the remaining mentions were in the implement prompts and in prose. A test keeps them from coming back. The skill shrinks to a usage note, and its rationale moved into repository documentation first, so a session that still loads it pays for a few lines and nothing the resolver guarantees is lost. The cost is that two places describe the resolver, and the note can drift from the command's flags. Refuted alternative: delete the skill so that no invocation can resolve. It removes the cost entirely. It lost because a lead's or an adopter's prompt that names the skill would then fail with nothing pointing it to the command.
