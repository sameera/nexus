---
title: "Harness Model Selection"
aliases: ["planning model", "implementing model", "harness section", "per-harness models", "model settings"]
touches: ["unattended-epic-implementation", "retroactive-implementation", "publishing-config-resolution", "settings-key-catalogue", "hub-settings-layer", "implement-fix-loop", "stage-session-command", "implement-fix-round"]
last_updated_by: "#1151"
status: active
verification: verified
---

# Harness Model Selection

The settings file has one section per coding-agent harness, named like the harness, and each section can name a planning model and an implementing model. The implement command resolves both before any agent runs. The implementing model runs every story session, and the planning model runs a retroactive run's planning and as-built sessions and every fix round.

## How It Works

The four model keys are rows in the one key catalogue, each recording its section, so the shared resolver reads them. The order, highest first, is the run's own option, the repository's harness section, the hub's own harness section, and the built-in. The workspace manifest's defaults never carry a model. Claude Code's planning model and implementing model each have a built-in, named by an alias that tracks the newest model of its line; Codex models have no built-in. No stage, prompt or check names a model. With no planning model, planning, the as-built session and fix rounds run on the implementing model or the harness default. A model the lead passes through to the harness wins over the settings for the stages it reaches. It never reaches the planning or as-built sessions. Analyze gets no model from the command. With nothing set, a Claude Code run uses the built-ins, and a Codex run passes no model. Before any session, the run prints each stage's model and the layer it came from. A value that starts with a dash, contains whitespace or is declared empty refuses the run and names the layer it came from. An undeclared key in the harness section prints one warning line.

## Key Invariants

1. Model values are resolved only through the shared resolver and the one catalogue.
2. A Codex section never affects a Claude Code run, and a Claude Code section never affects a Codex run.
3. With no model set and no option given, a Codex run's stages get exactly the arguments they got before.
4. Every model value is checked before any agent runs and before the branch exists, so no setting can add an option to the coding agent.
5. The implementing-model option beside a passed-through model is a usage error.
6. A model the account cannot use is found where it fails: planning continues, and a build or fix stage stops, naming the model and its layer.

## Integration Points

- [unattended-epic-implementation](unattended-epic-implementation.md) — resolves both models in its preflight and refuses an unsafe value there.
- [retroactive-implementation](retroactive-implementation.md) — its planning session uses the planning model; its as-built session uses the model planning ran on.
- [publishing-config-resolution](publishing-config-resolution.md) — the precedence chain and shared resolver every model value goes through.
- [settings-key-catalogue](settings-key-catalogue.md) — declares the four model keys, each with the harness section it lives in.
- [hub-settings-layer](hub-settings-layer.md) — a member takes an unset model from the hub's own settings, never from the manifest defaults.
- [implement-fix-loop](implement-fix-loop.md) — each fix round runs on the planning model; analyze rounds get none from the command.
- [stage-session-command](stage-session-command.md) — the epic, decision-record and analyze commands start their session on the planning model.
- [implement-fix-round](implement-fix-round.md) — the fix round that runs on the planning model this page resolves.

## Decision Log

### 2026-11-22 — #1041 — Set planning and implementing models per harness

The lead asked for one settings section per harness, each with a planning and an implementing model. A model name only makes sense for one harness, so keying it by section stops a hub's Claude Code model from reaching a Codex run. The keys sit in the one catalogue, so nothing parses settings itself. The implementing model applies to every run, because a team that sets it would otherwise see it ignored in ordinary runs. With no planning model, planning falls back instead of refusing, because the plan is never enforced. A model value becomes an argument to the coding agent and can come from a hub, so a value that could read as an option refuses the run. Refuted alternative: flat keys with a harness prefix inside the GitHub publishing block. That needs no resolver change. It lost because a model choice is not a publishing setting, and prefixed keys hide the grouping by harness the lead asked for.

### 2026-11-24 — #1068 — Reciprocal link from stage-session-command

The stage commands for the epic, decision-record and analyze stages read the planning model through this page's settings, so the two pages now link both ways.

### 2026-11-29 — #1099 — Story sessions run on the implementing model, fix rounds on the planning model

Claude Code's implementing model now has a built-in beside the planning model's, each an alias that tracks the newest model of its line, held in the one key catalogue. Story sessions run on the implementing model. Fix rounds move to the planning model, because a fix round has to judge what an analyze item really asks and whether fixing it would contradict the record, so it goes with judgment. The planning-model option no longer needs the retroactive option, because it now reaches fix rounds. A Claude Code run with nothing set now passes models it did not pass before, which ends the old invariant 3 for Claude Code. When the harness resolves no planning model, fix rounds fall back to the implementing model as planning does, so a Codex run that sets only an implementing model runs its fix rounds on it; the lead accepted this departure and follow-up #1109 tracks it. This reverses the #1041 reasoning that a team which sets an implementing model expects it on every stage that writes code. Refuted alternative: keep fix rounds on the implementing model. It is cheaper per round. It lost because a weaker fixer that misreads an item spends rounds against the cap.

### 2026-12-11 — #1151 — Reciprocal link from implement-fix-round

Epic #1151 split the fix round's own rules out of the implement-fix-loop page into the implement-fix-round page. That page states that the planning model runs every fix round, so this page now links to it. The link to implement-fix-loop stays, because that page still states that analyze gets no model from the command.
