---
title: "Component Flag Gate"
aliases: ["flag gate", "flag check", "declared flags", "command synopsis", "undeclared flag"]
touches: ["component-invocation-gate", "verb-reachability"]
last_updated_by: "#1283"
status: active
verification: verified
---

# Component Flag Gate

A shipped instruction that gives a toolkit command a long flag must use a flag that the command's synopsis declares. The synopsis is the part of a command's usage that starts with the command's name and lists its arguments and flags. The source repository's ordinary test run fails on an undeclared flag and names the file, the line, the command and the flag.

## How It Works

The check reads the same shipped bodies and the same code spans as the component invocation gate. It joins a command that continues over several lines of a fenced block and ignores a trailing comment. It treats a placeholder or a quoted value as one word. It reads a flag inside optional brackets and between the bars of a choice. A command inside a command substitution is checked as its own command. What follows a bare double dash belongs to another program and is not checked.

The declared flags come from the usage the executable holds for each command, read as a value from the registry that composes the usage text. Only the synopsis declares flags. The describing sentences under a synopsis declare nothing. A command with several synopses declares the flags of all of them.

An instruction that runs a command whose usage holds no synopsis fails. A declared command that no instruction runs does not fail, so a retired command kept only to refuse needs no usage.

## Key Invariants

1. Every long flag a shipped instruction gives a named command stands in that command's synopsis, or the ordinary test run fails.
2. A failure names the file, the line, the command and the flag.
3. The declared flags are read from the executable's own usage. No second list of flags exists.
4. The check executes nothing and makes no model call.
5. An instruction that runs a command with no synopsis fails. A declared command that no instruction runs does not.
6. The check does not see a flag named in prose, a one-letter flag, a flag held in a shell variable, or an inline span that wraps onto a second line.
7. The check cannot tell when a synopsis differs from what the command accepts.

## Integration Points

- [component-invocation-gate](component-invocation-gate.md) — checks the command name in the same code spans; this check reuses that gate's span reader and does not report again a name that gate already fails.
- [verb-reachability](verb-reachability.md) — supplies the declared command names and the usage text whose synopsis declares each command's flags.

## Decision Log

### 2026-12-27 — #1283 — The synopsis of each command is the declared list of its flags

The executable's usage is already the source the check on command names relies on, so the flag check needs no second list. The check covers every shipped instruction file, because only three commands had undeclared uses. Those were the two commands that file epics and stories and the one that writes the GitHub settings. All 21 undeclared uses were flags those commands accept, so the gap was in the usage and not in the instructions. The usage of the three was corrected first: missing flags were added, and two flags the commands refuse were removed. A test shows that each of the three accepts every flag it declares.

The check walks the command line itself and reuses only the span reader of the check on names. That check cuts a command at the first placeholder, bracket or bar, so it never sees most flags, and its results had to stay the same. The check fails an instruction that runs a command with no synopsis, and not the declaration, because some retired commands are declared only so that they can refuse.

The cost is that the check trusts the usage text. Outside the three corrected commands, a usage that differs from what the command accepts is not found, and some commands silently ignore an unknown flag. This also reverses earlier reasoning on the component invocation gate page, which said flags have no declared surface and that the gate never reads human prose. The check still runs nothing and keeps no copy, but it now reads the synopsis part of a text.

**Refuted alternative:** give every command a structured list of flags and print the usage from that list. It is stricter and reads no text. It lost because it rewrites the usage of about 110 commands inside one small story.
