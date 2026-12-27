/**
 * The flag half of the component-invocation gate (epic #1283, story #1307, decision record #1387, D6):
 * every long flag a shipped instruction gives a command is one the executable's own synopsis of that
 * command declares, and the synopses of the three commands that had a gap match what they accept.
 */

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { checkCommandFlags, declaredFlags, formatFlagProblems, readDeclaredFlags, type DeclaredFlags, type FlagProblem } from "./component-flags";
import { checkComponentInvocations, readToolkitSurfaces, scanComponentInvocations } from "./component-invocations";
import { runNexusCli } from "./nexus-cli";
import { authoredComponentRoot } from "./vendor-components";

const COMPONENTS: string = authoredComponentRoot(path.resolve(import.meta.dirname));
const DECLARED: DeclaredFlags = readDeclaredFlags();

/** A small declared surface: two commands with flags, one with none, one that declares no usage. */
const SAMPLE: DeclaredFlags = declaredFlags(
    ["file", "tree list", "tree drop", "show"],
    [
        [
            "  nexus file <path> --to <owner/repo or host/owner/repo> [--dry-run | --yes]",
            "             [--label <name>]",
            "      Files it. A described --imaginary flag is not declared here.",
        ].join("\n"),
        "  nexus tree list [--root <dir>]      Lists it, never with --verbose.",
        "  usage: nexus show <n>",
    ],
);

let tmpDirs: string[] = [];

function componentTree(body: string): string {
    const dir: string = fs.mkdtempSync(path.join(os.tmpdir(), "component-flags-"));
    tmpDirs.push(dir);
    fs.mkdirSync(path.join(dir, "commands"));
    fs.writeFileSync(path.join(dir, "commands", "a.md"), body);
    return dir;
}

function check(body: string): FlagProblem[] {
    return checkCommandFlags(componentTree(body), SAMPLE);
}

/** The flags a body is failed for, in document order. */
function refused(body: string): string[] {
    return check(body).map((problem: FlagProblem) => problem.flag ?? "");
}

function fence(...lines: string[]): string {
    return ["```bash", ...lines, "```", ""].join("\n");
}

/** A repeatable stream of choices, so a failing case can be run again. */
function chooser(seed: number): <T>(options: readonly T[]) => T {
    let state: number = seed;
    return <T>(options: readonly T[]): T => {
        state = (state * 1103515245 + 12345) % 2147483648;
        return options[Math.floor((state / 2147483648) * options.length)];
    };
}

afterEach(() => {
    for (const dir of tmpDirs) fs.rmSync(dir, { recursive: true, force: true });
    tmpDirs = [];
});

describe("a flag the command's synopsis does not declare", () => {
    it("fails, and the failure names the file, the line, the command and the flag (1283:G16)", () => {
        const problems: FlagProblem[] = check(`Intro.\n\nRun \`nexus tree list --depth 2\` first.\n`);
        expect(problems).toEqual([expect.objectContaining({ relPath: "commands/a.md", line: 3, command: "tree list", flag: "--depth" })]);
        const text: string = formatFlagProblems(problems);
        expect(text).toContain("commands/a.md:3");
        expect(text).toContain("nexus tree list");
        expect(text).toContain("--depth");
    });

    it("is judged by the flags of its own command, not of another (1283:G16)", () => {
        expect(refused(fence("nexus file a --root ."))).toEqual(["--root"]);
        expect(refused(fence("nexus tree list --root ."))).toEqual([]);
    });

    it("is not excused by the sentences that describe the command (1283:G16)", () => {
        expect(refused(fence("nexus file a --imaginary", "nexus tree list --verbose"))).toEqual(["--imaginary", "--verbose"]);
    });

    it("fails a command whose usage declares no synopsis, even when it is given no flag (1283:G16)", () => {
        const problems: FlagProblem[] = check("Run `nexus tree drop`.\n");
        expect(problems).toEqual([expect.objectContaining({ line: 1, command: "tree drop" })]);
        expect(formatFlagProblems(problems)).toContain("tree drop");
    });

    it("property: any mix of flags is refused exactly where the synopsis lacks the flag (1283:G16)", () => {
        const declared: string[] = ["--to", "--dry-run", "--yes", "--label"];
        const undeclared: string[] = ["--root", "--too", "--dry", "--label-all", "--no-yes"];
        for (let seed = 1; seed <= 300; seed++) {
            const pick = chooser(seed);
            const used: string[] = Array.from({ length: pick([0, 1, 2, 3, 4]) }, () => pick([...declared, ...undeclared]));
            const written: string = used.map((flag: string) => `${flag}${pick(["", " x", "=x", ' "a b"', " <n>"])}`).join(" ");
            const expected: string[] = used.filter((flag: string) => undeclared.includes(flag));
            expect(refused(fence(`nexus file a ${written}`)), written).toEqual(expected);
        }
    });
});

describe("where a flag can stand in an instruction", () => {
    it.each<[string, string, number]>([
        ["after a placeholder", fence("nexus file <path> --bad"), 2],
        ["after a placeholder with spaces and bars", fence("nexus file <a path|an url> --bad"), 2],
        ["after a quoted value with shell punctuation", fence('nexus file "<title>; <title>" --bad'), 2],
        ["after an issue reference", "Run `nexus file #<n> --bad`.\n", 1],
        ["inside optional brackets", fence("nexus file a [--bad <x>]"), 2],
        ["inside nested brackets", fence("nexus file a [--label <x> [--bad <y>]]"), 2],
        ["as the second choice in brackets", fence("nexus file a [--yes | --bad]"), 2],
        ["as the second choice in parentheses", fence("nexus file a (--yes | --bad)"), 2],
        ["on a continued line", fence("nexus file a \\", "    --bad"), 3],
        ["on a line continued after a trailing comment", fence("nexus file a \\", "    --label x \\ # omit --root when empty", "    --bad"), 4],
        ["in a command substitution", fence('X="$(nexus file a --to "<repo>" --bad)"'), 2],
        ["after a command substitution", fence('nexus file "$(gh repo view --json name)" --bad'), 2],
        ["between a quoted substitution and a quoted value", fence('nexus file "$(x)" --bad "y"'), 2],
        ["between two quoted substitutions", fence('nexus file "$DIR" --to "$(gh api user)" --bad "$(gh repo view)"'), 2],
        ["with its value attached", fence("nexus file a --bad=1"), 2],
    ])("is seen %s, on its own line (1283:G17)", (_where, body, line) => {
        expect(check(body)).toEqual([expect.objectContaining({ command: "file", flag: "--bad", line })]);
    });

    it.each<[string, string]>([
        ["a comment", fence("nexus file a # never --bad")],
        ["another command in the same line", fence("nexus file a && gh issue view 1 --bad", "nexus file a | jq --bad")],
        ["another command inside an argument", fence('nexus file "$(gh repo view --bad)"')],
        ["a command that contains this one", fence('gh issue view "$(nexus file a)" --bad')],
        ["the line after an uncontinued command", fence("nexus file a", "gh issue view 1 --bad")],
        ["what follows the end of options", fence("nexus file a -- --bad")],
        ["a quoted value", fence('nexus file a --label "not --bad"')],
        ["prose", "The `nexus file` command has no --bad flag.\n"],
    ])("is not taken from %s (1283:G17)", (_where, body) => {
        expect(check(body)).toEqual([]);
    });

    it("property: however the command is laid out, the same undeclared flag is found once (1283:G17)", () => {
        const values: string[] = ["a", "<n>", "<owner/repo or host/owner/repo>", '"<a>; <b>"', '"$DIR/x"', "#<n>"];
        for (let seed = 1; seed <= 300; seed++) {
            const pick = chooser(seed);
            const parts: string[] = ["--label x", "--yes", "[--dry-run | --yes]", "[--to <r>]"].filter(() => pick([true, false]));
            parts.splice(pick([0, parts.length]), 0, pick(["--bad", "[--bad]", "[--bad <v>]", "--bad=<v>"]));
            const lines: string = [`nexus file ${pick(values)}`, ...parts].reduce((text: string, part: string) => text + pick([" ", " \\\n    ", " \\  # note\n    "]) + part);
            expect(refused(fence(lines)), lines).toEqual(["--bad"]);
        }
    });
});

describe("the shipped instructions", () => {
    it("give no command a flag its synopsis does not declare (1283:G18)", () => {
        const problems: FlagProblem[] = checkCommandFlags(COMPONENTS, DECLARED);
        expect(problems.length, formatFlagProblems(problems)).toBe(0);
    });

    it("are really read: with no flag declared, the stage and the skills it loads are reported (1283:G18)", () => {
        const none: DeclaredFlags = new Map([...DECLARED.keys()].map((name: string) => [name, new Set<string>()]));
        const files: Set<string> = new Set(checkCommandFlags(COMPONENTS, none).map((problem: FlagProblem) => problem.relPath));
        expect([...files]).toEqual(expect.arrayContaining(["commands/nxs.epic.md", "agents/nxs-epic-gate.md", "skills/nxs-assets/SKILL.md"]));
    });

    it("still fail for a name the executable does not declare, whatever flags follow it (1283:G35)", () => {
        const surfaces = readToolkitSurfaces();
        const messages = (body: string): string[] => checkComponentInvocations(scanComponentInvocations(componentTree(body), surfaces)).map((p) => p.message);
        expect(messages(fence("nexus workspace statuss --root ."))).toEqual([expect.stringContaining("workspace statuss")]);
        expect(messages(fence("node .nexus/tools/x.mjs", "pnpm nexus:x", "tsx ./.claude/skills/x/y.ts"))).toHaveLength(3);
        expect(messages("The stage runs `.nexus/tools/x.mjs`.\n")).toHaveLength(1);
        expect(messages(fence("nexus workspace status --root ."))).toEqual([]);
    });
});

describe("the three commands whose usage left out flags", () => {
    /** The flags of one command, each with a value it takes, or none. */
    const VALUES: Record<string, string> = { "--retries": "2", "--retry-base-delay": "1", "--classification": "labels", "--project": "none" };
    const VALUELESS: string[] = ["--yes", "--no-project", "--dry-run", "--keep-manifest"];

    function given(flag: string): string[] {
        return VALUELESS.includes(flag) ? [flag] : [flag, VALUES[flag] ?? "x"];
    }

    /** Each command with what it needs beside flags. The named draft and folder do not exist, so nothing is filed. */
    const COMMANDS: Record<string, string[]> = {
        "create-epic": ["create-epic", "no-such-epic.md"],
        "create-story": ["create-story", "no-such-folder"],
        "config write-github": ["config", "write-github"],
    };

    /** Whether the executable takes these flags; it exits 2 on a flag it refuses, before it does anything. */
    async function accepts(command: string, flags: string[]): Promise<boolean> {
        const io = { cwd: componentTree(""), stdout: () => undefined, stderr: () => undefined };
        return (await runNexusCli([...COMMANDS[command], ...flags], io)) !== 2;
    }

    it.each(Object.keys(COMMANDS))("declare only flags the command accepts: %s (1283:G19)", async (command: string) => {
        const flags: string[] = [...(DECLARED.get(command) ?? [])];
        expect(flags.length).toBeGreaterThan(3);
        for (const flag of flags) expect(await accepts(command, given(flag)), flag).toBe(true);
        expect(await accepts(command, ["--no-such-flag"])).toBe(false);
    });

    it("property: any set of declared flags is accepted together (1283:G19)", async () => {
        for (const command of Object.keys(COMMANDS)) {
            for (let seed = 1; seed <= 20; seed++) {
                const pick = chooser(seed);
                const flags: string[] = [...(DECLARED.get(command) ?? [])].filter(() => pick([true, false])).flatMap(given);
                expect(await accepts(command, flags), `${command} ${flags.join(" ")}`).toBe(true);
            }
        }
    });
});

describe("the resolver's usage note", () => {
    const note: string = fs.readFileSync(path.join(COMPONENTS, "skills", "nxs-epic-resolve", "SKILL.md"), "utf8");
    const flagsOf = (text: string): string[] => [...new Set([...text.matchAll(/--[a-z][a-z-]*/g)].map((m: RegExpMatchArray) => m[0]))].sort();

    it("names the same flags in its usage line, its option descriptions and the executable's usage (1283:G20)", () => {
        const usageLine: string = /^nexus epic-resolve .*$/m.exec(note)?.[0] ?? "";
        const described: string[] = [...note.matchAll(/^- `(--[a-z-]+)/gm)].map((m: RegExpMatchArray) => m[1]).sort();
        const executable: string[] = [...(DECLARED.get("epic-resolve") ?? [])].sort();
        expect(executable.length).toBeGreaterThan(0);
        expect(flagsOf(usageLine)).toEqual(executable);
        expect(described).toEqual(executable);
    });
});
