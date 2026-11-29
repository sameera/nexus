/**
 * The resolver-skill gate (epic #1099, story #1101, decision record #1106, D2).
 *
 * Resolving an epic is a deterministic command, `nexus epic-resolve`. Loading the epic-resolve skill
 * to do it puts the skill's text into a model session for nothing, so no shipped component names the
 * skill: every place that resolves an epic names the command instead, in prose as well as in an
 * invocation, because a prose mention still sends a reader to the skill. The skill's own folder is
 * exempt, since its usage note names itself.
 *
 * Node builtins only; this file is not a bundle entry point.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { listComponentFiles } from "./vendor-components.js";

/** The skill no component may name. */
export const RESOLVER_SKILL = "nxs-epic-resolve";

/** The command every component names instead. */
export const RESOLVER_COMMAND = "nexus epic-resolve";

/** One line of one component that names the skill. */
export interface SkillMention {
    /** Posix-style path relative to the component root; empty when a text was scanned on its own. */
    relPath: string;
    /** 1-indexed line. */
    line: number;
    /** The line, trimmed. */
    text: string;
}

// The skill's name as a whole token: no letter, digit, dash or underscore touches it on either side.
const MENTION = new RegExp(`(?<![\\w-])${RESOLVER_SKILL}(?![\\w-])`);

/** Every line of `content` that names the skill. */
export function findSkillMentions(content: string): SkillMention[] {
    return content
        .split(/\r?\n/)
        .map((text, i) => ({ relPath: "", line: i + 1, text: text.trim() }))
        .filter((m) => MENTION.test(m.text));
}

/** Every mention of the skill in the component bodies under `componentRoot`, outside the skill's own folder. */
export function scanSkillMentions(componentRoot: string): SkillMention[] {
    const own = `skills/${RESOLVER_SKILL}/`;
    const found: SkillMention[] = [];
    for (const relPath of listComponentFiles(componentRoot)) {
        if (relPath.startsWith(own) || !relPath.endsWith(".md")) continue;
        const content = fs.readFileSync(path.join(componentRoot, ...relPath.split("/")), "utf8");
        for (const m of findSkillMentions(content)) found.push({ ...m, relPath });
    }
    return found;
}

/** The gate's failure text: one line per mention, naming the component, the line and the fix. */
export function formatSkillMentions(found: readonly SkillMention[]): string {
    return [
        `Resolver-skill gate (epic #1099): a shipped component names the ${RESOLVER_SKILL} skill; name the \`${RESOLVER_COMMAND}\` command instead:`,
        ...found.map((m) => `  - ${m.relPath}:${m.line} — ${m.text}`),
    ].join("\n");
}
