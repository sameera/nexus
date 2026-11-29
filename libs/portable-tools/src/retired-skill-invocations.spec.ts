/**
 * The resolver-skill gate (epic #1099, story #1101, D2): no shipped component and no `nexus implement`
 * prompt sends a session to the epic-resolve skill. Every place that resolves an epic names the
 * `nexus epic-resolve` command instead, so resolving an epic never loads the skill into a session.
 */

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { asBuiltPrompt, fixPrompt, planningPrompt, storyPrompt } from "./implement.js";
import { RESOLVER_SKILL, findSkillMentions, formatSkillMentions, scanSkillMentions } from "./retired-skill-invocations.js";
import { authoredComponentRoot, listComponentFiles } from "./vendor-components.js";

const SRC_DIR: string = path.resolve(import.meta.dirname);
const COMPONENTS: string = authoredComponentRoot(SRC_DIR);

let tmpDirs: string[] = [];

function componentTree(files: Record<string, string>): string {
    const dir: string = fs.mkdtempSync(path.join(os.tmpdir(), "skill-mentions-"));
    tmpDirs.push(dir);
    for (const [rel, content] of Object.entries(files)) {
        const abs: string = path.join(dir, ...rel.split("/"));
        fs.mkdirSync(path.dirname(abs), { recursive: true });
        fs.writeFileSync(abs, content);
    }
    return dir;
}

afterEach(() => {
    for (const dir of tmpDirs) fs.rmSync(dir, { recursive: true, force: true });
    tmpDirs = [];
});

describe("no shipped component sends a session to the epic-resolve skill (epic #1099, story #1101)", () => {
    it("finds no component that names the skill, outside the skill's own folder (1099:G4)", () => {
        const found = scanSkillMentions(COMPONENTS);
        expect(found.length, found.length > 0 ? formatSkillMentions(found) : undefined).toBe(0);
    });

    it("names the resolver command wherever a stage command resolves an epic (1099:G4)", () => {
        for (const stage of ["commands/nxs.epic.md", "commands/nxs.decision-record.md", "commands/nxs.analyze.md"]) {
            const body = fs.readFileSync(path.join(COMPONENTS, ...stage.split("/")), "utf8");
            expect(body, stage).toContain("nexus epic-resolve");
        }
    });

    it.each<[string, string]>([
        ["a slash invocation", "Start by running /nxs-epic-resolve 7.\n"],
        ["a codex skill invocation", "Run $nxs-epic-resolve 7 first.\n"],
        ["a prose mention in a code span", "The epic is rebuilt by the resolver (`nxs-epic-resolve`).\n"],
        ["a bare prose mention", "Load the nxs-epic-resolve skill, then read the record.\n"],
    ])("fails on %s, naming the component and the line (1099:G4)", (_name, body) => {
        const root = componentTree({ "commands/nxs.example.md": `# Example\n\n${body}` });
        const found = scanSkillMentions(root);
        expect(found).toEqual([expect.objectContaining({ relPath: "commands/nxs.example.md", line: 3 })]);
        const text = formatSkillMentions(found);
        expect(text).toContain("commands/nxs.example.md:3");
        expect(text).toContain("nexus epic-resolve");
    });

    it("passes a component that names the command, and a name that only contains the skill's name (1099:G4)", () => {
        const root = componentTree({
            "commands/nxs.example.md": "Run `nexus epic-resolve --epic <n>`; on failure it prints `epic-resolve <problem>: <message>`.\n",
            "skills/other/SKILL.md": "See nxs-epic-resolved-notes and my-nxs-epic-resolve-x for history.\n",
        });
        expect(scanSkillMentions(root)).toEqual([]);
    });

    it("leaves the skill's own folder alone, since the usage note names itself (1099:G4)", () => {
        const root = componentTree({ [`skills/${RESOLVER_SKILL}/SKILL.md`]: `---\nname: ${RESOLVER_SKILL}\n---\n` });
        expect(scanSkillMentions(root)).toEqual([]);
    });

    it("scans every shipped component body, so a new one is covered without a list to update (1099:G4)", () => {
        const bodies = listComponentFiles(COMPONENTS).filter((f) => f.endsWith(".md"));
        expect(bodies.length).toBeGreaterThan(10);
        const doctored = componentTree(Object.fromEntries(bodies.map((f) => [f, "Run /nxs-epic-resolve 1.\n"])));
        const named = new Set(scanSkillMentions(doctored).map((m) => m.relPath));
        expect(bodies.filter((f) => !f.startsWith(`skills/${RESOLVER_SKILL}/`)).every((f) => named.has(f))).toBe(true);
    });

    it("finds a mention on its own line number in a multi-line body (1099:G4)", () => {
        expect(findSkillMentions("a\nb\nrun /nxs-epic-resolve 3\nd\n")).toEqual([expect.objectContaining({ line: 3 })]);
    });
});

describe("no nexus implement prompt sends a session to the skill (epic #1099, story #1101)", () => {
    const ref = { epicPath: ".nexus/tmp/epic-7/epic.md", record: 9, issuesRepo: "o/r" };
    const none = { ...ref, record: null };

    it("writes no mention of the skill into any prompt the command builds (1099:G4)", () => {
        const prompts = [
            storyPrompt(7, { story: 1, waitsOn: [], last: false }, 40, "npm test", ref),
            storyPrompt(7, { story: 2, waitsOn: [1], last: true }, 40, "npm test", none, null, { plan: ".nexus/tmp/epic-7/implement-plan.md", choices: ".nexus/tmp/epic-7/implement-choices.md" }),
            planningPrompt(7, none),
            asBuiltPrompt(7, 5, true, none),
            fixPrompt(7, 1, 3, [], "npm test", 20, ref),
        ];
        for (const prompt of prompts) expect(findSkillMentions(prompt)).toEqual([]);
    });
});
