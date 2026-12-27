/**
 * The flag half of the component-invocation gate (epic #1283, story #1307, decision record #1387, D6).
 *
 * The gate on names checks that a shipped instruction names a command the executable declares. This one
 * checks that each long flag the instruction gives that command stands in the command's **synopsis**: the
 * part of its usage that starts with the command's name and lists its arguments and flags. The sentences
 * under a synopsis describe it and declare nothing. The usage is read as a value from the executable's own
 * registry, so no second list of flags exists, and nothing is executed.
 *
 * It reads the bodies and the code spans the gate on names reads, so an inline span that wraps onto a
 * second line is not read. It cannot see a flag named in prose, a one-letter flag, or a flag held in a
 * shell variable, and it cannot tell when a synopsis differs from what the command accepts.
 *
 * Node builtins only; this file is not a bundle entry point, so it is never itself vendored.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { codeSpans, readSegment } from "./component-invocations.js";
import { DISPATCH_NAMES, VERB_USAGES } from "./nexus-cli.js";
import { listComponentFiles } from "./vendor-components.js";

/** The long flags each dispatch name declares; undefined for a name whose usage holds no synopsis. */
export type DeclaredFlags = ReadonlyMap<string, ReadonlySet<string> | undefined>;

/** One failure: a flag its command does not declare, or a command that declares no synopsis. */
export interface FlagProblem {
    /** Posix-style path relative to the component root. */
    relPath: string;
    /** 1-indexed line the flag stands on, or the command when no flag is at fault. */
    line: number;
    /** The dispatch name, without the executable's own. */
    command: string;
    /** Absent when the command declares no synopsis. */
    flag?: string;
}

/** A long flag, wherever a word starts with one: `--out`, `[--out`, `${X:+--out`. */
const FLAG_RE = /(?<![\w-])--[a-z][a-z0-9-]*/g;

/** The first line of a synopsis; a stage verb's own usage line carries a `usage:` prefix. */
const SYNOPSIS_START_RE = /^ {2}(?:usage: )?nexus /;

/** A synopsis's further lines stand deeper than the six spaces of a describing sentence. */
const SYNOPSIS_CONTINUATION_RE = /^ {7,}\S/;

/** The synopses in one usage text, each on one line, without the summary some rows carry after a gap. */
function synopses(usage: string): string[] {
    const found: string[] = [];
    let open = false;
    for (const line of usage.split("\n")) {
        if (SYNOPSIS_START_RE.test(line)) {
            found.push(line.trim().replace(/^usage: /, "").replace(/\s{3,}.*$/, ""));
            open = true;
        } else if (open && SYNOPSIS_CONTINUATION_RE.test(line)) {
            found[found.length - 1] += ` ${line.trim()}`;
        } else {
            open = false;
        }
    }
    return found;
}

/** The longest declared name the words after the executable's own start with. */
function longestName(words: readonly string[], names: { has: (name: string) => boolean }): string | undefined {
    for (let take = words.length; take > 0; take--) {
        const candidate: string = words.slice(0, take).join(" ");
        if (names.has(candidate)) return candidate;
    }
    return undefined;
}

/** The flags each of `names` declares, read from the synopses in `usages`. */
export function declaredFlags(names: readonly string[], usages: readonly string[]): DeclaredFlags {
    const declared: Map<string, Set<string> | undefined> = new Map(names.map((name: string) => [name, undefined]));
    for (const synopsis of usages.flatMap(synopses)) {
        const name: string | undefined = longestName(synopsis.split(/\s+/).slice(1, 3), declared);
        if (name === undefined) continue;
        const flags: Set<string> = declared.get(name) ?? new Set();
        for (const [flag] of synopsis.matchAll(FLAG_RE)) flags.add(flag);
        declared.set(name, flags);
    }
    return declared;
}

/** The executable's own declaration, from the registry that composes its usage text. */
export function readDeclaredFlags(): DeclaredFlags {
    return declaredFlags(DISPATCH_NAMES, VERB_USAGES);
}

/** Stands in for a word whose content is no flag; upper case, so it never reads as a dispatch name. */
const FILLER = "X";

// Every mask keeps the length of what it covers, so an offset still leads back to its line.
const fill = (covered: string): string => FILLER.repeat(covered.length);
const blank = (covered: string): string => " ".repeat(covered.length);

/** One physical line with each placeholder and each quoted value as one word, and no comment. */
function maskLine(text: string): string {
    return (
        text
            .replace(/<[^\s<>(][^<>]*>/g, fill)
            // A quoted value that runs a command keeps its text: the command inside is an instruction too.
            .replace(/"(?:\$\([^()]*\)|[^"])*"|'[^']*'/g, (quoted: string): string => (quoted.startsWith('"') && quoted.includes("$(") ? quoted : fill(quoted)))
            // `#<n>` and `#12` are issue references, not comments.
            .replace(/(?<=^|\s)#(?![X\d]).*$/, blank)
    );
}

/** One command line as a shell would read it: continued lines joined, each part with its line number. */
interface CommandLine {
    text: string;
    parts: { start: number; line: number }[];
}

function commandLines(content: string): CommandLine[] {
    const found: CommandLine[] = [];
    let open: CommandLine | undefined;
    for (const span of codeSpans(content)) {
        const masked: string = maskLine(span.text);
        const continues: boolean = span.fenced && /\\\s*$/.test(masked);
        const text: string = `${masked.replace(/\\\s*$/, blank)} `;
        // A continuation runs into the next line of its own fence and nowhere else.
        const joins: boolean = open !== undefined && span.fenced && open.parts[open.parts.length - 1].line === span.line - 1;
        const target: CommandLine = joins && open !== undefined ? open : { text: "", parts: [] };
        if (!joins) found.push(target);
        target.parts.push({ start: target.text.length, line: span.line });
        target.text += text;
        open = continues ? target : undefined;
    }
    return found;
}

/** The texts a shell runs separately in one command line: the line itself, and each `$( … )` in it. */
function separateCommands(text: string): string[] {
    const commands: string[] = [];
    const lift = (_whole: string, inner: string, at: number): string => {
        commands.push(blank(text.slice(0, at + 2)) + inner);
        return fill(`$(${inner})`);
    };
    let rest: string = text;
    for (let before = ""; before !== rest; ) {
        before = rest;
        rest = rest.replace(/\$\(([^()]*)\)/, lift);
    }
    return [rest, ...commands];
}

/** Brackets and the bars between their choices are notation, not shell: `[--a | --b]` gives both flags. */
function openBrackets(text: string): string {
    let rest: string = text;
    for (let before = ""; before !== rest; ) {
        before = rest;
        rest = rest.replace(/\[[^[\]]*\]/g, (group: string) => group.replace(/[[\]|]/g, " "));
    }
    return rest;
}

/** Each named command in one command line, with the flags it is given and where each stands. */
function commandsGiven(text: string): { words: string[]; at: number; flags: { flag: string; at: number }[] }[] {
    const found: { words: string[]; at: number; flags: { flag: string; at: number }[] }[] = [];
    for (const command of separateCommands(text).map(openBrackets)) {
        let current: (typeof found)[number] | undefined;
        for (const segment of command.matchAll(/[^|;&()<>]+/g)) {
            const at: number = segment.index + segment[0].search(/\S|$/);
            // No command starts with a flag, so such a segment is a further choice: `(--a <x> | --b)`.
            if (!/^\s*--/.test(segment[0])) {
                if (segment[0].trim() === "") continue;
                const read = readSegment(segment[0]);
                current = read?.name === undefined ? undefined : { words: read.name.split(" "), at, flags: [] };
                if (current !== undefined) found.push(current);
            }
            // What follows a bare `--` belongs to another program.
            const own: string = segment[0].replace(/\s--(?=\s|$).*$/, "");
            for (const flag of own.matchAll(FLAG_RE)) current?.flags.push({ flag: flag[0], at: segment.index + flag.index });
        }
    }
    return found;
}

/**
 * Every flag problem in the shipped bodies under `componentRoot`, by file and then by line. A command
 * name the executable does not declare is the other half's failure, so it is not reported again here.
 */
export function checkCommandFlags(componentRoot: string, declared: DeclaredFlags): FlagProblem[] {
    const problems: FlagProblem[] = [];
    for (const relPath of listComponentFiles(componentRoot)) {
        if (!relPath.endsWith(".md")) continue;
        const content: string = fs.readFileSync(path.join(componentRoot, ...relPath.split("/")), "utf8");
        for (const { text, parts } of commandLines(content)) {
            const lineAt = (at: number): number => parts.reduce((line: number, part) => (part.start <= at ? part.line : line), parts[0].line);
            for (const given of commandsGiven(text)) {
                const command: string | undefined = longestName(given.words, declared);
                if (command === undefined) continue;
                const flags: ReadonlySet<string> | undefined = declared.get(command);
                if (flags === undefined) {
                    problems.push({ relPath, line: lineAt(given.at), command });
                    continue;
                }
                for (const { flag, at } of given.flags) {
                    if (!flags.has(flag)) problems.push({ relPath, line: lineAt(at), command, flag });
                }
            }
        }
    }
    return problems;
}

/** The gate's failure text: one line per problem, naming the file, the line, the command and the flag. */
export function formatFlagProblems(problems: readonly FlagProblem[]): string {
    return [
        "Component flag gate (epic #1283) — a shipped instruction and the executable's usage disagree:",
        ...problems.map(({ relPath, line, command, flag }: FlagProblem) =>
            flag === undefined
                ? `  - ${relPath}:${line} runs 'nexus ${command}', whose usage declares no synopsis`
                : `  - ${relPath}:${line} gives 'nexus ${command}' the flag '${flag}', which its usage does not declare`,
        ),
    ].join("\n");
}
